import type { Point } from "../pack";

interface Move {
  /** 两个手指中间在哪里，移了多少 */
  at: Point;
  by: Point;
  /** 离得比刚才远几倍 */
  times: number;
}

/** 记着按在画面上的手指。两个手指时，算出怎么移、放大多少（过去-9）。 */
export class Pinch {
  readonly #fingers = new Map<number, Point>();

  get active(): boolean {
    return this.#fingers.size > 1;
  }

  down(id: number, at: Point): void {
    this.#fingers.set(id, at);
  }

  up(id: number): void {
    this.#fingers.delete(id);
  }

  /** 一个手指动了。没有按下的，或只有一个手指时返回 null。 */
  move(id: number, at: Point): Move | null {
    if (!this.#fingers.has(id)) return null;
    const before = this.#span();
    this.#fingers.set(id, at);
    const now = this.#span();
    if (!before || !now) return null;
    return { at: now.at, by: { x: now.at.x - before.at.x, y: now.at.y - before.at.y }, times: before.apart > 0 ? now.apart / before.apart : 1 };
  }

  /** 前两个手指的中间和距离，第三个不算。 */
  #span(): { at: Point; apart: number } | null {
    const [one, two] = this.#fingers.values();
    if (!one || !two) return null;
    return { at: { x: (one.x + two.x) / 2, y: (one.y + two.y) / 2 }, apart: Math.hypot(one.x - two.x, one.y - two.y) };
  }
}
