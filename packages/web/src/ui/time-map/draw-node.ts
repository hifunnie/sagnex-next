import type { MapNode } from "./layout";
import { type NodeMotion, RIPPLE_SECONDS, SECOND_RIPPLE } from "./motion";
import { breathOf, type Pen, phaseOf, type Picture, shorten } from "./picture";

const FULL = Math.PI * 2;
const DOT_SIZE = 13;
const CAPSULE_HEIGHT = 29;
/** 胶囊里圆点和左右留白一共多宽 */
const CAPSULE_ROOM = 38;
const MAX_NAME = 240;
const MIN_NAME = 26;

const clamp = (value: number) => Math.max(0, Math.min(1, value));
const mix = (from: number, to: number, part: number) => from + (to - from) * part;

function circle(pen: Pen, radius: number) {
  pen.beginPath();
  pen.arc(0, 0, radius, 0, FULL);
}

/** 动-3：两圈波纹，一前一后荡开。 */
function drawRipples(pen: Pen, { paint }: Picture, { sinceDone, shown }: NodeMotion) {
  if (sinceDone === null) return;
  [0, SECOND_RIPPLE].forEach((delay, index) => {
    const part = sinceDone / RIPPLE_SECONDS - delay;
    if (part < 0 || part > 1) return;
    pen.globalAlpha = shown * (1 - part) * 0.75;
    pen.strokeStyle = paint[index === 0 ? "past-glow" : "past-trail"];
    pen.lineWidth = 2.2 * (1 - part) + 0.4;
    circle(pen, 8 + 30 * (1 - (1 - part) ** 3));
    pen.stroke();
  });
}

/** 名称最多写多宽：不盖住同一行两边的任务，也不伸到底的外面。放大后就能看到更多。 */
function nameRoom({ camera, motion }: Picture, { beside, inside }: MapNode): number {
  const halves = beside.map(({ id, away }) => ((motion.nodes.get(id)?.open ?? 0) > 0.5 ? (away * camera.zoom) / 2 - 4 : away * camera.zoom - 14));
  return Math.max(MIN_NAME, Math.min(MAX_NAME, Math.min(inside * camera.zoom - 8, ...halves) * 2 - CAPSULE_ROOM));
}

/** 动-1：圆点弹开成白色胶囊，露出名称。返回胶囊有多宽。 */
function drawCapsule(pen: Pen, picture: Picture, node: MapNode, { open, shown }: NodeMotion, title: string): number {
  const { paint } = picture;
  pen.font = `600 13px ${paint.font}`;
  const name = shorten(pen, title, nameRoom(picture, node));
  const width = Math.max(DOT_SIZE, mix(DOT_SIZE, pen.measureText(name).width + CAPSULE_ROOM, open));
  const height = Math.max(DOT_SIZE - 1, mix(DOT_SIZE, CAPSULE_HEIGHT, Math.min(1.12, open)));
  const shape = (grow: number, down = 0) => {
    pen.beginPath();
    pen.roundRect(-width / 2 - grow, -height / 2 - grow + down, width + grow * 2, height + grow * 2, height / 2 + grow);
  };
  pen.fillStyle = paint["past-shade"];
  for (const [grow, strength] of [[5, 0.04], [3, 0.06], [1.5, 0.08]] as const) {
    pen.globalAlpha = shown * strength * clamp(open);
    shape(grow, 3);
    pen.fill();
  }
  pen.globalAlpha = shown;
  pen.fillStyle = paint["bg-surface"];
  pen.strokeStyle = paint["doing-mark"];
  pen.lineWidth = 1.6;
  shape(0);
  pen.fill();
  pen.stroke();
  const dotAt = -width / 2 + mix(width / 2, 15, clamp(open));
  for (const [color, radius] of [["doing-soft", 6.5], ["doing-mark", 3.6]] as const) {
    pen.fillStyle = paint[color];
    pen.beginPath();
    pen.arc(dotAt, 0, radius, 0, FULL);
    pen.fill();
  }
  const written = clamp((open - 0.55) / 0.4);
  if (written > 0) {
    pen.save();
    shape(0);
    pen.clip();
    pen.globalAlpha = shown * written;
    pen.fillStyle = paint["text-main"];
    pen.textBaseline = "middle";
    pen.fillText(name, -width / 2 + 26, 1);
    pen.restore();
  }
  return width;
}

/** 动-6：那时还没有的任务，很淡的虚线圆点。 */
function drawFuture(pen: Pen, { paint }: Picture, hovered: boolean) {
  pen.strokeStyle = paint["todo-mark"];
  pen.lineWidth = 1.2;
  pen.setLineDash([2, 2.5]);
  circle(pen, hovered ? 6 : 4.5);
  pen.stroke();
  pen.setLineDash([]);
}

/** 圆点：待开始空心，已完成绿色，已暂停琥珀色加两竖。颜色一层层盖上去，慢慢变过去。 */
function drawDot(pen: Pen, { paint }: Picture, { done, paused, shown }: NodeMotion, hovered: boolean) {
  const radius = mix(mix(4.8, 5.6, done), 8, paused) * (hovered ? 1.25 : 1);
  pen.lineWidth = 1.6;
  circle(pen, radius);
  for (const [part, fill, line] of [[1, "bg-surface", "todo-mark"], [done, "past-done", "done-mark"], [paused, "paused-soft", "paused-mark"]] as const) {
    if (part < 0.01) continue;
    pen.globalAlpha = shown * clamp(part);
    pen.fillStyle = paint[fill];
    pen.strokeStyle = paint[line];
    pen.fill();
    pen.stroke();
  }
  if (paused < 0.5) return;
  pen.lineWidth = 1.8;
  pen.beginPath();
  for (const x of [-2, 2]) {
    pen.moveTo(x, -2.8);
    pen.lineTo(x, 2.8);
  }
  pen.stroke();
}

/** 当天写过备注的，右上角有一个小圆点。 */
function drawNote(pen: Pen, { paint }: Picture, width: number, shown: number) {
  pen.globalAlpha = shown;
  pen.fillStyle = paint["past-note"];
  pen.strokeStyle = paint["bg-surface"];
  pen.lineWidth = 1.6;
  const [x, y] = width > 0 ? [width / 2 - 3, -13] : [7, -7];
  pen.beginPath();
  pen.arc(x, y, 4, 0, FULL);
  pen.fill();
  pen.stroke();
}

/** 动-8：一圈光，从外面收拢到任务边上；说到下一件时散开。 */
function drawMark(pen: Pen, { paint }: Picture, { marked, shown, paused }: NodeMotion, width: number) {
  if (marked < 0.02) return;
  const grow = 5 + 11 * (1 - marked);
  const [across, down] = width > 0 ? [width, CAPSULE_HEIGHT] : [DOT_SIZE, DOT_SIZE];
  pen.strokeStyle = paint[paused > 0.5 ? "paused-mark" : "past-glow"];
  for (const [line, strength] of [[7, 0.16], [2, 0.8]] as const) {
    pen.globalAlpha = shown * marked * strength;
    pen.lineWidth = line;
    pen.beginPath();
    pen.roundRect(-across / 2 - grow, -down / 2 - grow, across + grow * 2, down + grow * 2, down / 2 + grow);
    pen.stroke();
  }
}

/** 一个任务。大小不跟着缩放变，缩得再小也点得到。 */
export function drawNode(pen: Pen, picture: Picture, node: MapNode): void {
  const now = picture.motion.nodes.get(node.id);
  if (!now || now.shown < 0.02) return;
  const breath = now.open > 0.5 ? 1 + 0.012 * breathOf(picture.time, phaseOf(node)) : 1;
  const scale = (now.size * breath) / picture.camera.zoom;
  const hovered = picture.hovered === node.id;
  pen.save();
  pen.translate(node.x, node.y);
  pen.scale(scale, scale);
  drawRipples(pen, picture, now);
  pen.globalAlpha = now.shown;
  let width = 0;
  if (now.open > 0.04) width = drawCapsule(pen, picture, node, now, picture.titles.get(node.id) ?? "");
  else if (now.status === null) drawFuture(pen, picture, hovered);
  else drawDot(pen, picture, now, hovered);
  drawMark(pen, picture, now, now.open > 0.5 ? width : 0);
  if (picture.noted.has(node.id)) drawNote(pen, picture, now.open > 0.5 ? width : 0, now.shown);
  pen.restore();
}
