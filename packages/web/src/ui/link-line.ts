import type { Point } from "./pack";

/** 实线：默认是排先后或移动；虚线：默认只是有关联 */
export type LinkLine = "solid" | "dashed";
export type LinkTargets = ReadonlyMap<string, LinkLine>;

const NODE = "[data-flow-node]";
/** 离边多近开始自动滚动 */
const EDGE = 64;
/** 最快每秒滚多少 */
const SPEED = 900;
/** 线两头至少平着走这么远，往回连时也看得出方向 */
const FLAT = 32;

export const nodeAt = (el: Element | null): HTMLElement | null => el?.closest<HTMLElement>(NODE) ?? null;
export const idOf = (node: HTMLElement): string => node.dataset["flowNode"] ?? "";

/** 鼠标下面能连的那一项。 */
export function targetAt({ x, y }: Point, targets: LinkTargets): HTMLElement | null {
  const node = nodeAt(document.elementFromPoint(x, y));
  return node && targets.has(idOf(node)) ? node : null;
}

function curve(from: Point, to: Point): string {
  const flat = Math.max(FLAT, Math.abs(to.x - from.x) / 2);
  return `M${from.x} ${from.y}C${from.x + flat} ${from.y} ${to.x - flat} ${to.y} ${to.x} ${to.y}`;
}

/** 靠近两头时该往哪边滚：-1 到 1，越靠边越快。 */
function pull(at: number, low: number, high: number): number {
  if (at < low + EDGE) return Math.max(-1, (at - low) / EDGE - 1);
  return at > high - EDGE ? Math.min(1, 1 - (high - at) / EDGE) : 0;
}

/** 拖到边上时，滚动鼠标下面的那条任务流和整个页面（详情-15）。 */
function scrollNear({ x, y }: Point, seconds: number): void {
  const lane = document.elementFromPoint(x, y)?.closest("[data-flow-scroll]");
  if (lane) {
    const { left, right } = lane.getBoundingClientRect();
    lane.scrollLeft += pull(x, left, right) * SPEED * seconds;
  }
  window.scrollBy(0, pull(y, 0, window.innerHeight) * SPEED * seconds);
}

export interface LinkDrag {
  source: HTMLElement;
  targets: LinkTargets;
  /** 鼠标现在的位置 */
  pointer: { current: Point };
  /** 从哪里开始拖的 */
  start: Point;
}

/** 拖的过程中每一帧：滚动、找到下面的任务、画线。直接改画面，不让整页跟着重算。返回怎么收拾。 */
export function followLink(root: HTMLElement, svg: SVGSVGElement, { source, targets, pointer, start }: LinkDrag): () => void {
  const nodes = [...root.querySelectorAll<HTMLElement>(NODE)];
  const mark = (node: HTMLElement) => (node === source ? "from" : targets.has(idOf(node)) ? "yes" : "no");
  nodes.forEach((node) => (node.dataset["link"] = mark(node)));
  const [path, dot] = [svg.querySelector("path"), svg.querySelector("circle")];
  let over: HTMLElement | null = null;
  let last = performance.now();
  /** 离开按下的地方以后才自动滚动，免得靠边的任务一拖就滚走 */
  let away = false;
  let frame = 0;

  const draw = () => {
    const { right, top, height } = source.getBoundingClientRect();
    const box = over?.getBoundingClientRect();
    const end = box ? { x: box.left, y: box.top + box.height / 2 } : pointer.current;
    path?.setAttribute("d", curve({ x: right, y: top + height / 2 }, end));
    dot?.setAttribute("cx", String(end.x));
    dot?.setAttribute("cy", String(end.y));
    svg.dataset["line"] = (over && targets.get(idOf(over))) ?? "solid";
  };
  const tick = (now: number) => {
    const at = pointer.current;
    away ||= Math.hypot(at.x - start.x, at.y - start.y) > EDGE;
    if (away) scrollNear(at, (now - last) / 1000);
    last = now;
    const next = targetAt(at, targets);
    if (next !== over) {
      if (over) over.dataset["link"] = "yes";
      if (next) next.dataset["link"] = "over";
      over = next;
    }
    draw();
    frame = requestAnimationFrame(tick);
  };
  draw();
  frame = requestAnimationFrame(tick);
  return () => {
    cancelAnimationFrame(frame);
    nodes.forEach((node) => delete node.dataset["link"]);
  };
}
