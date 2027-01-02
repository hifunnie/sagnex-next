import type { Point, Size } from "./pack";

/** 线弯一点点，两张卡片正对着时也看得出是一条线 */
const BEND = 0.06;

export interface GraphLine {
  d: string;
  /** 两头的圆点，停在卡片边上 */
  ends: [Point, Point];
  middle: Point;
}

/** 两张卡片之间的线，从边到边，不进到卡片下面：变淡的卡片是半透明的，会透出来。 */
export function graphLine(a: Point, b: Point, card: Size): GraphLine {
  const half = { x: card.width / 2, y: card.height / 2 };
  const by = { x: b.x - a.x, y: b.y - a.y };
  // 从中心走到边上，要走全程的几分之几。
  const part = Math.min(0.5, half.x / Math.abs(by.x), half.y / Math.abs(by.y));
  const at = (rate: number) => ({ x: a.x + half.x + by.x * rate, y: a.y + half.y + by.y * rate });
  const [from, to] = [at(part), at(1 - part)];
  const bend = { x: (from.x + to.x) / 2 + (to.y - from.y) * BEND, y: (from.y + to.y) / 2 - (to.x - from.x) * BEND };
  const middle = { x: (from.x + to.x) / 4 + bend.x / 2, y: (from.y + to.y) / 4 + bend.y / 2 };
  return { d: `M${from.x} ${from.y}Q${bend.x} ${bend.y} ${to.x} ${to.y}`, ends: [from, to], middle };
}
