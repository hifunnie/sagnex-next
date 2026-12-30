import type { Point } from "../pack";
import { drawPart } from "./draw-part";
import type { LinkLine, LinkMotion } from "./link-lines";
import { type Pen, type Picture, shorten } from "./picture";

const PLAIN = 0.45;
const DIM = 0.15;
const MAX_TEXT = 260;
const LABEL = { side: 10, line: 18, around: 6 };
/** 说明先放在线的正中，和别的说明重叠时往两边挪 */
const LABEL_SPOTS = [0.5, 0.36, 0.64, 0.24, 0.76];

/** 当时有的每一条线。只看一张卡片时，和它无关的跟着变淡。 */
function eachLink({ lines, linkMotion, clearOf }: Picture, draw: (line: LinkLine, now: LinkMotion, clear: number) => void) {
  for (const line of lines) {
    const now = linkMotion.get(line.link.id);
    const [a, b] = line.link.ends;
    if (now) draw(line, now, Math.max(0, Math.min(1, clearOf(a.cardId) + clearOf(b.cardId) - 0.3)));
  }
}

const plainOf = ({ look }: LinkMotion) => PLAIN + (PLAIN - DIM) * Math.min(0, look);

/** 动-9：从两端往中间连。 */
function stroke(pen: Pen, { camera, paint }: Picture, { points }: LinkLine, { grown }: LinkMotion, width: number) {
  const thin = 1 / camera.zoom;
  pen.strokeStyle = paint["past-link"];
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
  pen.fillStyle = paint["past-link"];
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

interface Spot extends Point {
  width: number;
  height: number;
}

const apart = (a: Spot, b: Spot) => Math.abs(a.x - b.x) * 2 >= a.width + b.width || Math.abs(a.y - b.y) * 2 >= a.height + b.height;

/** 过去-13：变清楚的线，写出说明和两端的名称。 */
export function drawLabels(pen: Pen, picture: Picture): void {
  const { camera, paint } = picture;
  const taken: Spot[] = [];
  eachLink(picture, ({ link, points }, { look }) => {
    if (look < 0.3) return;
    const small = { font: `500 12px ${paint.font}`, color: paint["text-soft"] };
    const [a, b] = link.ends.map((end) => end.name) as [string, string];
    pen.font = small.font;
    // 一行写不下时，两端各占一行。
    const names = pen.measureText(`${a} 和 ${b}`).width > MAX_TEXT ? [a, `和 ${b}`] : [`${a} 和 ${b}`];
    const about = link.text ? [{ text: link.text, font: `600 13px ${paint.font}`, color: paint["text-main"] }] : [];
    const rows = [...about, ...names.map((text) => ({ text, ...small }))].map((row) => {
      pen.font = row.font;
      const text = shorten(pen, row.text, MAX_TEXT);
      return { ...row, text, width: pen.measureText(text).width };
    });
    const size = { width: Math.max(...rows.map((row) => row.width)) + LABEL.side * 2, height: rows.length * LABEL.line + LABEL.around * 2 };
    const spots = LABEL_SPOTS.map((part): Spot => {
      const at = points[Math.round(part * (points.length - 1))] as Point;
      return { x: at.x * camera.zoom, y: at.y * camera.zoom, ...size };
    });
    const spot = spots.find((one) => taken.every((other) => apart(one, other))) ?? spots[0];
    if (!spot) return;
    taken.push(spot);
    pen.save();
    pen.scale(1 / camera.zoom, 1 / camera.zoom);
    pen.translate(spot.x, spot.y);
    pen.globalAlpha = look;
    pen.fillStyle = paint["bg-surface"];
    pen.strokeStyle = paint["past-edge"];
    pen.lineWidth = 1;
    pen.beginPath();
    pen.roundRect(-size.width / 2, -size.height / 2, size.width, size.height, 10);
    pen.fill();
    pen.stroke();
    pen.textBaseline = "middle";
    rows.forEach((row, index) => {
      pen.font = row.font;
      pen.fillStyle = row.color;
      pen.fillText(row.text, -row.width / 2, -size.height / 2 + LABEL.around + LABEL.line * (index + 0.5));
    });
    pen.restore();
  });
}
