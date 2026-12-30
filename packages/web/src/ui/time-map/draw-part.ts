import type { Point } from "../pack";
import type { Pen } from "./picture";

/** 画线的一段，from 和 to 是 0 到 1。返回画到的那一点。 */
export function drawPart(pen: Pen, points: readonly Point[], from: number, to: number): Point {
  const last = points.length - 1;
  const at = (part: number): Point => {
    const index = Math.min(last - 1, Math.floor(part * last));
    const [a, b] = [points[index] as Point, points[index + 1] as Point];
    const rest = part * last - index;
    return { x: a.x + (b.x - a.x) * rest, y: a.y + (b.y - a.y) * rest };
  };
  const [start, end] = [at(from), at(to)];
  pen.beginPath();
  pen.moveTo(start.x, start.y);
  for (let index = Math.floor(from * last) + 1; index < to * last; index += 1) pen.lineTo((points[index] as Point).x, (points[index] as Point).y);
  pen.lineTo(end.x, end.y);
  pen.stroke();
  return end;
}
