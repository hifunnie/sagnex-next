import type { PastStatus } from "@sagnex/domain";
import { isCalm, readPaint } from "@/design";
import type { Point, Size } from "../pack";
import { type Camera, fitTo, glide, toScreen, zoomAt } from "./camera";
import { drawPicture } from "./draw";
import { boundsOf, type TimeLayout } from "./layout";
import { createMotion, jumpTo, type MapMark, type MotionGoal, moveOn } from "./motion";
import { type LinkLine, type LinkMotion, looksOf, moveLinks } from "./link-lines";
import { type Focus, pickAt } from "./pick";
import type { Pen } from "./picture";

export interface StageView {
  layout: TimeLayout;
  titles: ReadonlyMap<string, string>;
  status: ReadonlyMap<string, PastStatus>;
  hints: ReadonlyMap<string, string>;
  /** 全部软关联的线，以及当时已经有的是哪些 */
  lines: readonly LinkLine[];
  linked: ReadonlySet<string>;
  /** 只看哪张卡片。null 是全部 */
  chosen: string | null;
  /** 和它有关联的卡片 */
  near: ReadonlySet<string>;
  /** 字幕正说到哪个任务 */
  mark: MapMark | null;
  /** 显示那时还没有的任务 */
  future: boolean;
  speed: number;
  /** 拖动时间或从头播放时加一，画面直接变过去 */
  jumps: number;
}

const NEAR = 0.45;
const FAR = 0.12;
const FUTURE = 0.38;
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

const clearIn = ({ chosen, near }: StageView, cardId: string) => {
  if (chosen === null || chosen === cardId) return 1;
  return near.has(cardId) ? NEAR : FAR;
};

function goalOf(view: StageView): MotionGoal {
  const { layout, status, mark, future, speed } = view;
  const shownOf = (id: string, now: PastStatus) => (now ? 1 : future ? FUTURE : 0) * clearIn(view, layout.nodes.get(id)?.cardId ?? "");
  return { status, shownOf, wires: layout.wires, mark, speed };
}

/** 卡片有多亮：有正在做的最亮，只有暂停的亮一半。 */
function lightOf(ids: readonly string[], status: StageView["status"]): number {
  if (ids.some((id) => status.get(id) === "in_progress")) return 1;
  return ids.some((id) => status.get(id) === "paused") ? 0.45 : 0;
}

const inView = ({ x, y }: Point, { width, height }: Size) => x > EDGE && x < width - EDGE && y > EDGE && y < height - UNDER;

/** 浮层在画布的哪里。它总是在下面，只看上边和左右。 */
function within(panel: Element, canvas: Element) {
  const [box, base] = [panel.getBoundingClientRect(), canvas.getBoundingClientRect()];
  return { left: box.left - base.left, right: box.right - base.left, top: box.top - base.top };
}

const isUnder = ({ x, y }: Point, { left, right, top }: ReturnType<typeof within>) => x > left - COVER_EDGE && x < right + COVER_EDGE && y > top - COVER_EDGE;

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
  #view: StageView | null = null;
  #shapes: Path2D[] = [];
  #size: Size = { width: 0, height: 0 };
  #camera: Camera = { zoom: 1, x: 0, y: 0 };
  /** 正在移过去的地方 */
  #heading: Camera | null = null;
  #hovered: string | null = null;
  /** 停了一会儿的东西，有关的线变清楚 */
  #focus: Focus | null = null;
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
    this.#stale = true;
    if (moved) this.#shapes = next.layout.plots.map((plot) => shapeOf(plot.edge));
    if (moved || before?.jumps !== next.jumps || isCalm()) this.#settle(next);
    if (moved) this.#fit(false);
    else if (before?.chosen !== next.chosen) this.#fit(true);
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
    return this.#view && pickAt(at, this.#view, this.#motion, this.#camera);
  }

  /** 鼠标在哪个任务上，圆点马上变大一点。 */
  hover(id: string | null): void {
    if (id === this.#hovered) return;
    this.#hovered = id;
    this.#stale = true;
  }

  /** 过去-13：鼠标停在什么上面，和它有关的线变清楚。 */
  look(at: Focus | null): void {
    this.#focus = at;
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

  #settle(view: StageView): void {
    jumpTo(this.#motion, goalOf(view));
    this.#moveLinks(view, null);
    for (const plot of view.layout.plots) this.#lit.set(plot.id, lightOf(plot.ids, view.status));
  }

  #moveLinks({ lines, linked, speed }: StageView, seconds: number | null): boolean {
    const shown = lines.filter(({ link }) => linked.has(link.id));
    return moveLinks(this.#links, looksOf(shown, this.#focus), seconds && seconds * Math.max(1, speed));
  }

  /** 往目标走一点，返回还有没有东西在动。 */
  #advance(view: StageView, seconds: number): boolean {
    let moving = moveOn(this.#motion, goalOf(view), seconds);
    if (this.#moveLinks(view, seconds)) moving = true;
    if (this.#heading) {
      this.#aim(glide(this.#camera, this.#heading, seconds));
      if (this.#camera === this.#heading) this.#heading = null;
    }
    for (const { id, ids } of view.layout.plots) {
      const light = this.#lit.get(id) ?? 0;
      const goal = lightOf(ids, view.status);
      // 正在做的一直在呼吸。
      if (goal === 1) moving = true;
      if (Math.abs(goal - light) < STILL) continue;
      this.#lit.set(id, light + (goal - light) * (1 - Math.exp(-seconds * LIGHT_SPEED)));
      moving = true;
    }
    return moving;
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
    if (calm) this.#moveLinks(view, null);
    this.#draw(view, calm ? null : at / 1000);
  };

  #draw(view: StageView, time: number | null): void {
    const { layout, titles, hints, lines } = view;
    drawPicture(this.#pen, {
      layout,
      titles,
      hints,
      lines,
      linkMotion: this.#links,
      shapes: this.#shapes,
      glow: this.#glow,
      motion: this.#motion,
      lit: this.#lit,
      clearOf: (id) => clearIn(view, id),
      camera: this.#camera,
      size: this.#size,
      ratio: this.#canvas.width / this.#size.width,
      hovered: this.#hovered,
      time,
      paint: this.#paint,
    });
  }
}
