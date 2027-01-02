import { drawPart } from "./draw-part";
import type { LinkLine, LinkMotion } from "./link-lines";
import type { Pen, Picture } from "./picture";

const PLAIN = 0.45;
const DIM = 0.15;

/** 当时有的每一条线。只看一张卡片时，和它无关的跟着变淡。 */
function eachLink({ lines, linkMotion, clearOf }: Picture, draw: (line: LinkLine, now: LinkMotion, clear: number) => void) {
  for (const line of lines) {
    const now = linkMotion.get(line.link.id);
    const [a, b] = line.link.ends;
    if (now && plainOf(now) > 0) draw(line, now, Math.max(0, Math.min(1, clearOf(a.cardId) + clearOf(b.cardId) - 0.3)));
  }
}

const plainOf = ({ look }: LinkMotion) => Math.max(0, PLAIN + (PLAIN - DIM) * Math.min(0, look));

/** 动-9：从两端往中间连。 */
function stroke(pen: Pen, { camera, paint }: Picture, { points }: LinkLine, { grown }: LinkMotion, width: number) {
  const thin = 1 / camera.zoom;
  pen.strokeStyle = paint["soft-link"];
  pen.lineWidth = width * thin;
  pen.setLineDash([4 * thin, 5 * thin]);
  if (grown === 1) drawPart(pen, points, 0, 1);
  else {
    drawPart(pen, points, 0, grown / 2);
    drawPart(pen, points.toReversed(), 0, grown / 2);
  }
  pen.setLineDash([]);
}

/** 平时的线垫在最下面，经过别的卡片时从下面穿过。 */
export function drawUnderLinks(pen: Pen, picture: Picture): void {
  eachLink(picture, (line, now, clear) => {
    pen.globalAlpha = clear * plainOf(now);
    stroke(pen, picture, line, now, 1.2);
  });
}

/** 停在卡片边缘的小圆点。 */
function drawEnds(pen: Pen, { camera, paint }: Picture, { link, points }: LinkLine, alpha: number) {
  pen.globalAlpha = alpha;
  pen.fillStyle = paint["soft-link"];
  pen.strokeStyle = paint["bg-surface"];
  pen.lineWidth = 1.5 / camera.zoom;
  link.ends.forEach(({ taskId }, index) => {
    const at = points.at(index === 0 ? 0 : -1);
    if (taskId !== null || !at) return;
    pen.beginPath();
    pen.arc(at.x, at.y, 4 / camera.zoom, 0, Math.PI * 2);
    pen.fill();
    pen.stroke();
  });
}

/** 盖在卡片上面的部分：连着任务的那一头、边缘的圆点，和变清楚的线。 */
export function drawTopLinks(pen: Pen, picture: Picture): void {
  const { layout, shapes } = picture;
  eachLink(picture, (line, now, clear) => {
    layout.plots.forEach(({ id }, index) => {
      if (!line.link.ends.some((end) => end.cardId === id && end.taskId !== null)) return;
      pen.save();
      pen.clip(shapes[index] as Path2D);
      pen.globalAlpha = clear * plainOf(now);
      stroke(pen, picture, line, now, 1.2);
      pen.restore();
    });
    if (now.look > 0) {
      pen.globalAlpha = now.look;
      stroke(pen, picture, line, now, 2);
    }
    drawEnds(pen, picture, line, Math.max(clear * plainOf(now) * 1.6, now.look));
  });
}
