export interface Size {
  width: number;
  height: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface Packed extends Size {
  /** 每一项的左上角，次序和传入的相同 */
  points: Point[];
}

const TRIES = 30;

/** 像写字一样从左往右排，超过 limit 就换行。 */
function wrap(sizes: readonly Size[], limit: number, gap: number): Packed {
  const points: Point[] = [];
  let [x, y, rowHeight, width] = [0, 0, 0, 0];
  for (const size of sizes) {
    if (x > 0 && x + size.width > limit) {
      x = 0;
      y += rowHeight + gap;
      rowHeight = 0;
    }
    points.push({ x, y });
    x += size.width + gap;
    width = Math.max(width, x - gap);
    rowHeight = Math.max(rowHeight, size.height);
  }
  return { points, width, height: y + rowHeight };
}

/** 把大小不同的方块排成几行，整体尽量接近 aspect（宽除以高），这样缩放后最大。most 是最宽能到多少。 */
export function packRows(sizes: readonly Size[], aspect: number, gap: number, most = Infinity): Packed {
  const widest = Math.max(0, ...sizes.map((size) => size.width));
  const total = sizes.reduce((sum, size) => sum + size.width + gap, 0);
  let best = wrap(sizes, widest, gap);
  const need = ({ width, height }: Size) => Math.max(width / aspect, height);
  for (let step = 1; step <= TRIES; step += 1) {
    const limit = widest + ((total - widest) * step) / TRIES;
    if (limit > most) break;
    const next = wrap(sizes, limit, gap);
    if (need(next) < need(best)) best = next;
  }
  return best;
}
