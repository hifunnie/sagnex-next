import type { Point } from "../pack";
import type { TimeLayout } from "./layout";
import type { Focus } from "./pick";
import type { LinkEnd, MapLink } from "./picture";

export interface LinkLine {
  link: MapLink;
  /** 从一端到另一端，拆成一小段一小段 */
  points: Point[];
}

const STEPS = 32;
const BEND = 0.12;
/** 同样两张卡片之间有几条时，一条比一条弯，不会重合 */
const MORE_BEND = 0.1;
const SEARCH_STEPS = 60;
const SEARCH_ROUNDS = 12;

/** 这一点在不在一圈线里面 */
export function isInside({ x, y }: Point, edge: readonly Point[]): boolean {
  let inside = false;
  edge.forEach((a, index) => {
    const b = edge.at(index - 1) as Point;
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  });
  return inside;
}

/** 从卡片中间出发，走到哪里正好离开卡片。返回 0 到 1。 */
function leaving(at: (part: number) => Point, edge: readonly Point[]): number {
  let [low, high] = [0, 0];
  while (high < 1 && isInside(at(high), edge)) [low, high] = [high, high + 1 / SEARCH_STEPS];
  for (let round = 0; round < SEARCH_ROUNDS; round += 1) {
    const half = (low + high) / 2;
    if (isInside(at(half), edge)) low = half;
    else high = half;
  }
  return high;
}

/** 过去-12：线停在哪里就表示连着什么。 */
export function routeLinks({ plots, nodes }: TimeLayout, links: readonly MapLink[]): LinkLine[] {
  const between = new Map<string, number>();
  const plotOf = new Map(plots.map((plot) => [plot.id, plot]));
  const startOf = ({ cardId, taskId }: LinkEnd): { at: Point; edge: Point[] | null } | null => {
    const node = taskId === null ? undefined : nodes.get(taskId);
    if (node) return { at: node, edge: null };
    const plot = plotOf.get(cardId);
    if (!plot) return null;
    const { left, right, top, bottom } = plot.bounds;
    return { at: { x: (left + right) / 2, y: (top + bottom) / 2 }, edge: plot.edge };
  };
  return links.flatMap((link) => {
    const [a, b] = link.ends.map(startOf);
    if (!a || !b) return [];
    const pair = link.ends.map((end) => end.cardId).toSorted().join(" ");
    const already = between.get(pair) ?? 0;
    between.set(pair, already + 1);
    const bend = BEND + MORE_BEND * already;
    const top = { x: (a.at.x + b.at.x) / 2 + (b.at.y - a.at.y) * bend, y: (a.at.y + b.at.y) / 2 - Math.abs(b.at.x - a.at.x) * bend };
    const at = (part: number): Point => {
      const [u, v, w] = [(1 - part) ** 2, 2 * part * (1 - part), part ** 2];
      return { x: u * a.at.x + v * top.x + w * b.at.x, y: u * a.at.y + v * top.y + w * b.at.y };
    };
    const from = a.edge ? leaving(at, a.edge) : 0;
    const to = b.edge ? 1 - leaving((part) => at(1 - part), b.edge) : 1;
    return [{ link, points: Array.from({ length: STEPS + 1 }, (_, step) => at(from + ((to - from) * step) / STEPS)) }];
  });
}

/** 一条线现在画成什么样。 */
export interface LinkMotion {
  /** 连起来了多少，0 到 1 */
  grown: number;
  /** 1 是变清楚，-1 是变淡，0 是平时，再小就看不见（HIDDEN） */
  look: number;
}

const GROW_SECONDS = 0.8;
const LOOK_SPEED = 12;
const STILL = 0.01;
const HIDDEN = -1.5;

/** 看得见，才指得着 */
export const isSeen = ({ look }: LinkMotion) => look > (HIDDEN - 1) / 2;

const touches = ({ id, ends }: MapLink, focus: Focus) => {
  if (focus.type === "link") return id === focus.id;
  return ends.some((end) => (focus.type === "task" ? end.taskId : end.cardId) === focus.id);
};

/** 过去-13：指向的东西没有软关联时，所有的线都不变。过去-14：isShown 不成立的平时不显示，指向它时才显示。 */
export function looksOf(lines: readonly LinkLine[], focus: Focus | null, isShown: (link: MapLink) => boolean): Map<string, number> {
  const some = focus !== null && lines.some(({ link }) => touches(link, focus));
  const lookOf = (link: MapLink) => {
    if (some && touches(link, focus)) return 1;
    if (!isShown(link)) return HIDDEN;
    return some ? -1 : 0;
  };
  return new Map(lines.map(({ link }) => [link.id, lookOf(link)]));
}

/** 往目标走一点。seconds 为 null 时直接到位。返回还有没有东西在动。 */
export function moveLinks(motion: Map<string, LinkMotion>, looks: ReadonlyMap<string, number>, seconds: number | null): boolean {
  let moving = false;
  for (const id of motion.keys()) if (!looks.has(id)) motion.delete(id);
  for (const [id, goal] of looks) {
    const { grown, look } = motion.get(id) ?? { grown: 0, look: 0 };
    if (seconds !== null && grown === 1 && look === goal) continue;
    const next = look + (goal - look) * (seconds === null ? 1 : 1 - Math.exp(-seconds * LOOK_SPEED));
    motion.set(id, { grown: seconds === null ? 1 : Math.min(1, grown + seconds / GROW_SECONDS), look: Math.abs(goal - next) < STILL ? goal : next });
    moving = true;
  }
  return moving;
}
