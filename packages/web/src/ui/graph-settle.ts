import type { Point, Size } from "./pack";

/** 两张卡片之间至少留这么多 */
const GAP = 12;

const covers = (a: Point, b: Point, card: Size) => Math.abs(a.x - b.x) < card.width + GAP && Math.abs(a.y - b.y) < card.height + GAP;

/** 想放在 wanted，被别的卡片占着时，换到最近的空处（关系图-5）。 */
export function settle(wanted: Point, others: readonly Point[], card: Size, width: number): Point {
  const right = Math.max(0, width - card.width);
  const at = { x: Math.min(right, Math.max(0, wanted.x)), y: Math.max(0, wanted.y) };
  const free = (spot: Point) => spot.x >= 0 && spot.x <= right && spot.y >= 0 && !others.some((other) => covers(spot, other, card));
  if (free(at)) return at;
  // 最近的空处一定贴着某几张卡片的边。
  const beside = (own: number, all: readonly number[], size: number) => [own, ...all.flatMap((other) => [other - size - GAP, other + size + GAP])];
  const xs = beside(at.x, others.map((other) => other.x), card.width);
  const ys = beside(at.y, others.map((other) => other.y), card.height);
  const far = (spot: Point) => Math.hypot(spot.x - at.x, spot.y - at.y);
  let best = { x: at.x, y: Math.max(0, ...others.map((other) => other.y)) + card.height + GAP };
  for (const x of xs) {
    for (const y of ys) {
      const spot = { x, y };
      if (far(spot) < far(best) && free(spot)) best = spot;
    }
  }
  return best;
}

/** 拖过的卡片放在拖到的地方，其他的放在算好的地方，仍然互不盖住。 */
export function arrange(layout: ReadonlyMap<string, Point>, moved: ReadonlyMap<string, Point>, card: Size, width: number): Map<string, Point> {
  const placed = new Map<string, Point>();
  const put = (id: string, at: Point) => placed.set(id, settle(at, [...placed.values()], card, Math.max(width, at.x + card.width)));
  for (const id of layout.keys()) {
    const at = moved.get(id);
    if (at) put(id, { ...at, x: Math.min(at.x, Math.max(0, width - card.width)) });
  }
  for (const [id, at] of layout) if (!placed.has(id)) put(id, at);
  return placed;
}
