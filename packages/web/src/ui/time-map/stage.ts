import { isCalm, readPaint } from "@/design";
import type { Point, Size } from "../pack";
import { type Camera, fitTo, glide, toScreen, zoomAt } from "./camera";
import { drawPicture } from "./draw";
import { type Attention, attentionOf, cardClear, goalOf, isLinkShown, lightOf, type StageView } from "./goal";
import { boundsOf } from "./layout";
import { createMotion, jumpTo, type MotionGoal, moveOn } from "./motion";
import { isSeen, type LinkMotion, looksOf, moveLinks } from "./link-lines";
import { type Focus, pickAt } from "./pick";
import type { Pen } from "./picture";

const LIGHT_SPEED = 4;
const STILL = 0.005;
const MAX_STEP = 0.05;
const MAX_RATIO = 2;
const EDGE = 80;
/** 下面这么高是字幕和播放条，画面在这里淡出 */
const UNDER = 200;
/** 展开的任务有多宽，也算在被挡住里 */
const COVER_EDGE = 60;
const GLOW_PIXELS = 256;

/** 提前画好一团光，之后只要贴上去。 */
function glowImage(color: string): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = GLOW_PIXELS;
  const pen = canvas.getContext("2d") as Pen;
  const half = GLOW_PIXELS / 2;
  const light = pen.createRadialGradient(half, half, 0, half, half, half);
  // 颜色后面的两位是透明度。
  for (const [at, alpha] of [[0, "45"], [0.5, "1a"], [1, "00"]] as const) light.addColorStop(at, `${color}${alpha}`);
  pen.fillStyle = light;
  pen.fillRect(0, 0, GLOW_PIXELS, GLOW_PIXELS);
  return canvas;
}

/** 几个点连成一圈，每个点当作弯曲的中心，边就是圆滑的。 */
function shapeOf(edge: readonly Point[]): Path2D {
  const path = new Path2D();
  const middle = (a: Point, b: Point) => [(a.x + b.x) / 2, (a.y + b.y) / 2] as const;
  path.moveTo(...middle(edge.at(-1) as Point, edge[0] as Point));
  edge.forEach((point, index) => path.quadraticCurveTo(point.x, point.y, ...middle(point, edge[(index + 1) % edge.length] as Point)));
  path.closePath();
  return path;
}

function lineThrough(points: readonly Point[]): Path2D {
  const path = new Path2D();
  for (const { x, y } of points) path.lineTo(x, y);
  return path;
}

const inView = ({ x, y }: Point, { width, height }: Size) => x > EDGE && x < width - EDGE && y > EDGE && y < height - UNDER;

/** 浮层在画布的哪里。它总是在下面，只看上边和左右。 */
function within(panel: Element, canvas: Element) {
  const [box, base] = [panel.getBoundingClientRect(), canvas.getBoundingClientRect()];
  return { left: box.left - base.left, right: box.right - base.left, top: box.top - base.top };
}

const isUnder = ({ x, y }: Point, { left, right, top }: ReturnType<typeof within>) => x > left - COVER_EDGE && x < right + COVER_EDGE && y > top - COVER_EDGE;

interface Plan {
  zoom: number;
  goal: MotionGoal;
  links: ReadonlyMap<string, number>;
  /** 每张卡片要多亮、多清楚 */
  cards: { id: string; light: number; clear: number }[];
}

/** 画布和它的动画。页面只告诉它现在是什么样，怎么变过去由它自己管。 */
export class Stage {
  readonly #canvas: HTMLCanvasElement;
  /** 盖在画布上、跟着一起移动的按钮层 */
  readonly #layer: HTMLElement;
  readonly #pen: Pen;
  readonly #paint = readPaint();
  readonly #glow = glowImage(this.#paint["past-glow"]);
  readonly #motion = createMotion();
  readonly #links = new Map<string, LinkMotion>();
  readonly #lit = new Map<string, number>();
  readonly #clear = new Map<string, number>();
  readonly #widths = new Map<string, number>();
  #view: StageView | null = null;
  #shapes: Path2D[] = [];
  #wires: Path2D[] = [];
  #size: Size = { width: 0, height: 0 };
  #camera: Camera = { zoom: 1, x: 0, y: 0 };
  /** 正在移过去的地方 */
  #heading: Camera | null = null;
  #hovered: string | null = null;
  /** 停了一会儿的东西，有关的线变清楚 */
  #focus: Focus | null = null;
  /** 现在要变成什么样。页面、指着的东西和缩放都没变时一直用同一份，不用每一帧重算 */
  #plan: Plan | null = null;
  #last = performance.now();
  #stale = true;
  #waiting = 0;

  constructor(canvas: HTMLCanvasElement, layer: HTMLElement) {
    this.#canvas = canvas;
    this.#layer = layer;
    this.#pen = canvas.getContext("2d") as Pen;
    this.#waiting = requestAnimationFrame(this.#frame);
  }

  stop(): void {
    cancelAnimationFrame(this.#waiting);
  }

  show(next: StageView): void {
    const before = this.#view;
    const moved = before?.layout !== next.layout;
    this.#view = next;
    this.#plan = null;
    this.#stale = true;
    if (moved) {
      this.#shapes = next.layout.plots.map((plot) => shapeOf(plot.edge));
      this.#wires = next.layout.wires.map((wire) => lineThrough(wire.points));
    }
    if (moved) this.#fit(false);
    else if (before?.chosen !== next.chosen) this.#fit(true);
    // 名称放不放得下要看缩放，所以先摆好画面。
    if (moved || before?.jumps !== next.jumps) this.#settle(next);
  }

  resize(next: Size): void {
    this.#size = next;
    const ratio = Math.min(MAX_RATIO, window.devicePixelRatio || 1);
    this.#canvas.width = Math.round(next.width * ratio);
    this.#canvas.height = Math.round(next.height * ratio);
    this.#fit(false);
  }

  /** 看全部，或者看选中的那张卡片。 */
  fit(): void {
    this.#fit(true);
  }

  /** 让这个任务出现在画面里，也不被 panel 挡住。 */
  reveal(id: string, panel: Element | null = null): void {
    const node = this.#view?.layout.nodes.get(id);
    if (!node) return;
    const { width, height } = this.#size;
    const spot = toScreen(this.#camera, node);
    const cover = panel && within(panel, this.#canvas);
    if (inView(spot, this.#size) && !(cover && isUnder(spot, cover))) return;
    const goal = { x: width / 2, y: cover ? Math.max(EDGE, cover.top / 2) : height / 2 };
    const next = { ...this.#camera, x: this.#camera.x + goal.x - spot.x, y: this.#camera.y + goal.y - spot.y };
    this.#heading = cover && !isCalm() ? next : null;
    if (!this.#heading) this.#aim(next);
  }

  drag(dx: number, dy: number): void {
    this.#heading = null;
    this.#aim({ ...this.#camera, x: this.#camera.x + dx, y: this.#camera.y + dy });
  }

  zoom(at: Point, times: number): void {
    this.#heading = null;
    this.#aim(zoomAt(this.#camera, at, times));
  }

  pick(at: Point): Focus | null {
    if (!this.#view) return null;
    const linked = new Set([...this.#links].flatMap(([id, now]) => (isSeen(now) ? [id] : [])));
    return pickAt(at, { ...this.#view, linked, widths: this.#widths }, this.#motion, this.#camera);
  }

  /** 鼠标在哪个任务上，圆点马上变大一点。 */
  hover(id: string | null): void {
    if (id === this.#hovered) return;
    this.#hovered = id;
    this.#stale = true;
  }

  /** 过去-13、过去-14：鼠标停在什么上面，和它有关的线、它在的卡片变清楚。 */
  look(at: Focus | null): void {
    this.#focus = at;
    this.#plan = null;
    this.#stale = true;
  }

  #aim(camera: Camera): void {
    this.#camera = camera;
    this.#stale = true;
    this.#layer.style.transform = `translate(${camera.x}px, ${camera.y}px) scale(${camera.zoom})`;
    this.#layer.style.setProperty("--at-shrink", String(1 / camera.zoom));
  }

  #fit(smooth: boolean): void {
    if (!this.#view || this.#size.width === 0 || this.#view.layout.plots.length === 0) return;
    const next = fitTo(boundsOf(this.#view.layout, this.#view.chosen), this.#size);
    this.#heading = smooth && !isCalm() ? next : null;
    if (!this.#heading) this.#aim(next);
  }

  #attention(view: StageView): Attention {
    const focus = this.#focus;
    if (focus?.type === "task") return attentionOf(view, view.layout.nodes.get(focus.id)?.cardId ?? null);
    return attentionOf(view, focus?.type === "card" ? focus.id : null);
  }

  #planFor(view: StageView): Plan {
    const { zoom } = this.#camera;
    if (this.#plan?.zoom === zoom) return this.#plan;
    const attention = this.#attention(view);
    const now = view.lines.filter(({ link }) => view.linked.has(link.id));
    this.#plan = {
      zoom,
      goal: goalOf(view, attention, zoom),
      links: looksOf(now, this.#focus, (link) => isLinkShown(attention, link)),
      cards: view.layout.plots.map((plot) => ({ id: plot.id, light: lightOf(view, attention, plot), clear: cardClear(view, attention, plot.id) })),
    };
    return this.#plan;
  }

  #settle(view: StageView): void {
    const { goal, links, cards } = this.#planFor(view);
    jumpTo(this.#motion, goal);
    moveLinks(this.#links, links, null);
    this.#moveCards(cards, null);
  }

  /** 卡片慢慢变亮变淡。seconds 为 null 时直接到位。 */
  #moveCards(cards: Plan["cards"], seconds: number | null): boolean {
    const part = seconds === null ? 1 : 1 - Math.exp(-seconds * LIGHT_SPEED);
    let moving = false;
    for (const { id, light, clear } of cards) {
      for (const [now, goal] of [[this.#lit, light], [this.#clear, clear]] as const) {
        const from = now.get(id) ?? 0;
        if (Math.abs(goal - from) < STILL) continue;
        now.set(id, from + (goal - from) * part);
        moving = true;
      }
    }
    return moving;
  }

  /** 往目标走一点，返回还有没有东西在动。 */
  #advance(view: StageView, seconds: number): boolean {
    const { goal, links, cards } = this.#planFor(view);
    let moving = moveOn(this.#motion, goal, seconds);
    if (moveLinks(this.#links, links, seconds * Math.max(1, view.speed))) moving = true;
    if (this.#moveCards(cards, seconds)) moving = true;
    if (this.#heading) {
      this.#aim(glide(this.#camera, this.#heading, seconds));
      if (this.#camera === this.#heading) this.#heading = null;
    }
    // 正在做的一直在呼吸。
    return moving || goal.breathing;
  }

  readonly #frame = (at: number): void => {
    this.#waiting = requestAnimationFrame(this.#frame);
    const seconds = Math.min(MAX_STEP, (at - this.#last) / 1000);
    this.#last = at;
    const view = this.#view;
    if (!view || this.#size.width === 0) return;
    const calm = isCalm();
    const moving = !calm && this.#advance(view, seconds);
    // 没有变化就不重画，省电。
    if (!moving && !this.#stale) return;
    this.#stale = false;
    if (calm) this.#settle(view);
    this.#draw(view, calm ? null : at / 1000);
  };

  #draw(view: StageView, time: number | null): void {
    const { layout, titles, hints, lines, mark } = view;
    drawPicture(this.#pen, {
      layout,
      titles,
      hints,
      lines,
      linkMotion: this.#links,
      shapes: this.#shapes,
      wires: this.#wires,
      glow: this.#glow,
      motion: this.#motion,
      lit: this.#lit,
      clearOf: (id) => this.#clear.get(id) ?? 0,
      camera: this.#camera,
      size: this.#size,
      ratio: this.#canvas.width / this.#size.width,
      hovered: this.#hovered,
      spoken: mark?.id ?? null,
      widths: this.#widths,
      time,
      paint: this.#paint,
    });
  }
}
