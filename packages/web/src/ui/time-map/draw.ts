import type { Point } from "../pack";
import { drawNode } from "./draw-node";
import { breathOf, type LinkEnd, type Pen, phaseOf, type Picture, shorten } from "./picture";

function drawPlots(pen: Pen, { layout, shapes, lit, clearOf, camera, paint }: Picture) {
  layout.plots.forEach((plot, index) => {
    const shape = shapes[index] as Path2D;
    const light = lit.get(plot.id) ?? 0;
    const clear = clearOf(plot.id);
    // 用两圈很淡的宽线当影子。画布自带的模糊影子会拖慢画面。
    pen.save();
    pen.translate(0, 4);
    pen.strokeStyle = paint["past-shade"];
    for (const [width, strength] of [[14, 0.03], [6, 0.04]] as const) {
      pen.globalAlpha = clear * light * strength;
      pen.lineWidth = width;
      pen.stroke(shape);
    }
    pen.restore();
    pen.globalAlpha = clear;
    pen.fillStyle = paint["bg-subtle"];
    pen.fill(shape);
    pen.globalAlpha = clear * light;
    pen.fillStyle = paint["bg-surface"];
    pen.fill(shape);
    pen.globalAlpha = clear * (0.4 + 0.5 * light);
    pen.strokeStyle = paint["past-edge"];
    pen.lineWidth = 1 / camera.zoom;
    pen.stroke(shape);
  });
}

const GLOW_SIZE = 82;
const GLOW_GROW = 30;

/** 正在做的地方，底下有一团慢慢呼吸的光。 */
function drawGlow(pen: Pen, { layout, motion, glow, time }: Picture) {
  for (const [id, node] of motion.nodes) {
    const at = layout.nodes.get(id);
    if (!at || node.glow < 0.02) continue;
    const radius = (GLOW_SIZE + GLOW_GROW * node.glow) * (1 + 0.09 * breathOf(time, phaseOf(at)));
    pen.globalAlpha = node.glow * node.shown;
    pen.drawImage(glow, at.x - radius, at.y - radius, radius * 2, radius * 2);
  }
}

function endPoint({ layout }: Picture, { cardId, taskId }: LinkEnd): Point | null {
  if (taskId) return layout.nodes.get(taskId) ?? null;
  const box = layout.plots.find((plot) => plot.id === cardId)?.bounds;
  return box ? { x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2 } : null;
}

function drawLinks(pen: Pen, picture: Picture) {
  const { links, hovered, clearOf, camera, time, paint } = picture;
  const thin = 1 / camera.zoom;
  pen.strokeStyle = paint["past-link"];
  pen.setLineDash([4 * thin, 5 * thin]);
  for (const { ends } of links) {
    const [a, b] = ends.map((end) => endPoint(picture, end));
    if (!a || !b) continue;
    const strong = hovered !== null && ends.some((end) => end.taskId === hovered);
    pen.globalAlpha = strong ? 0.9 : 0.35 * Math.min(1, clearOf(ends[0].cardId) + clearOf(ends[1].cardId) - 0.3);
    pen.lineWidth = (strong ? 1.8 : 1.1) * thin;
    pen.lineDashOffset = strong && time !== null ? -time * 25 * thin : 0;
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    pen.beginPath();
    pen.moveTo(a.x, a.y);
    pen.quadraticCurveTo((a.x + b.x) / 2 + dy * 0.12, (a.y + b.y) / 2 - Math.abs(dx) * 0.12, b.x, b.y);
    pen.stroke();
  }
  pen.setLineDash([]);
  pen.lineDashOffset = 0;
}

/** 画线的一段，from 和 to 是 0 到 1。返回画到的那一点。 */
function drawPart(pen: Pen, points: readonly Point[], from: number, to: number): Point {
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

/** 动-4：墨色流到一半，头上有一滴。 */
function drawFlowing(pen: Pen, { camera, paint }: Picture, points: readonly Point[], ink: number, shown: number) {
  const thin = 1 / camera.zoom;
  pen.globalAlpha = shown;
  pen.strokeStyle = paint["doing-mark"];
  pen.lineWidth = 3 * thin;
  const head = drawPart(pen, points, 0, 1 - (1 - ink) ** 2);
  for (const [radius, strength] of [[11, 0.18], [7, 0.3], [3.4, 1]] as const) {
    pen.globalAlpha = shown * strength;
    pen.fillStyle = paint[radius > 4 ? "past-glow" : "accent-deep"];
    pen.beginPath();
    pen.arc(head.x, head.y, radius * thin, 0, Math.PI * 2);
    pen.fill();
  }
}

const SPARK_EVERY = 5.1;
const SPARK_SECONDS = 1.9;

/** 动-2：正在做的任务，前一步来的线偶尔流过一点亮光。 */
function drawSpark(pen: Pen, { camera, paint }: Picture, points: readonly Point[], since: number, shown: number) {
  const part = (since % SPARK_EVERY) / SPARK_SECONDS;
  if (part >= 1) return;
  pen.globalAlpha = shown * 0.85 * Math.sin(part * Math.PI);
  pen.strokeStyle = paint["past-flow"];
  pen.lineWidth = 2.4 / camera.zoom;
  drawPart(pen, points, Math.max(0, part * 1.25 - 0.25), Math.min(1, part * 1.25));
}

/** 已经走过的线。通到正在做的任务的那条最深。 */
function drawInk(pen: Pen, picture: Picture, points: readonly Point[], index: number, live: boolean, shown: number) {
  const { motion, camera, time, paint } = picture;
  const ink = motion.ink[index] ?? 0;
  if (ink <= 0) return;
  if (ink < 1) return drawFlowing(pen, picture, points, ink, shown);
  pen.globalAlpha = shown * (live ? 0.95 : 0.6);
  pen.strokeStyle = paint[live ? "doing-mark" : "past-trail"];
  pen.lineWidth = (live ? 2.4 : 1.8) / camera.zoom;
  drawPart(pen, points, 0, 1);
  if (live && time !== null) drawSpark(pen, picture, points, time + index * 1.7, shown);
}

function drawWires(pen: Pen, picture: Picture) {
  const { layout, motion, camera, paint } = picture;
  layout.wires.forEach(({ from, to, points }, index) => {
    const [a, b] = [motion.nodes.get(from), motion.nodes.get(to)];
    if (!a || !b) return;
    const shown = Math.min(a.shown, b.shown);
    if (shown < 0.02) return;
    pen.globalAlpha = shown * 0.7;
    pen.strokeStyle = paint["past-wire"];
    pen.lineWidth = 1.3 / camera.zoom;
    drawPart(pen, points, 0, 1);
    drawInk(pen, picture, points, index, b.status === "in_progress", shown);
  });
}

/** 卡片名称不跟着缩放变大变小，缩得再小也看得清。 */
function drawTitles(pen: Pen, { layout, hints, lit, clearOf, camera, paint }: Picture) {
  pen.textBaseline = "alphabetic";
  for (const { id, title, titleAt, bounds } of layout.plots) {
    pen.save();
    pen.translate(titleAt.x, titleAt.y);
    pen.scale(1 / camera.zoom, 1 / camera.zoom);
    pen.globalAlpha = clearOf(id);
    const hint = hints.get(id) ?? "";
    pen.font = `500 12px ${paint.font}`;
    const hintWidth = pen.measureText(hint).width;
    pen.font = `600 14px ${paint.font}`;
    pen.fillStyle = paint[(lit.get(id) ?? 0) > 0.3 ? "text-main" : "text-soft"];
    const name = shorten(pen, title, (bounds.right - titleAt.x) * camera.zoom - hintWidth - 24);
    pen.fillText(name, 0, 0);
    const width = pen.measureText(name).width;
    pen.font = `500 12px ${paint.font}`;
    pen.fillStyle = paint["text-faint"];
    pen.fillText(hint, width + 9, 0);
    pen.restore();
  }
}

export function drawPicture(pen: Pen, picture: Picture): void {
  const { camera, size, ratio, layout, motion } = picture;
  pen.setTransform(ratio, 0, 0, ratio, 0, 0);
  pen.clearRect(0, 0, size.width, size.height);
  pen.setTransform(ratio * camera.zoom, 0, 0, ratio * camera.zoom, ratio * camera.x, ratio * camera.y);
  pen.lineCap = "round";
  pen.lineJoin = "round";
  drawPlots(pen, picture);
  drawGlow(pen, picture);
  drawLinks(pen, picture);
  drawWires(pen, picture);
  // 展开的画在最上面，不会被旁边的圆点盖住。
  const nodes = [...layout.nodes.values()].toSorted((a, b) => (motion.nodes.get(a.id)?.open ?? 0) - (motion.nodes.get(b.id)?.open ?? 0));
  for (const node of nodes) drawNode(pen, picture, node);
  pen.globalAlpha = 1;
  drawTitles(pen, picture);
}
