import type { Point, Size } from "../pack";
import type { Bounds } from "./layout";

/** 画面看向哪里：先放大 zoom 倍，再移动 x、y。 */
export interface Camera extends Point {
  zoom: number;
}

const MIN_ZOOM = 0.25;
const MAX_ZOOM = 2.4;
const MAX_FIT = 1.35;
/** 上面让出时间范围，下面让出字幕和播放条 */
const ROOM = { side: 24, top: 66, bottom: 196 };
/** 窄屏时上面有两行，也不缩得太小：先看最上面的，其余的拖过去看 */
const NARROW = { below: 720, side: 8, top: 108, bottom: 170, zoom: 0.62 };
const GLIDE_SPEED = 7;

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

export const toScreen = ({ zoom, x, y }: Camera, point: Point): Point => ({ x: point.x * zoom + x, y: point.y * zoom + y });

/** 让这一块正好放进窗口。 */
export function fitTo({ left, top, right, bottom }: Bounds, { width, height }: Size): Camera {
  const narrow = width < NARROW.below;
  const { side, top: above, bottom: under } = narrow ? NARROW : ROOM;
  const free = { width: width - side * 2, height: height - above - under };
  const zoom = clamp(Math.min(free.width / (right - left), free.height / (bottom - top)), narrow ? NARROW.zoom : MIN_ZOOM, MAX_FIT);
  const spare = Math.max(0, free.height - (bottom - top) * zoom);
  return { zoom, x: width / 2 - ((left + right) / 2) * zoom, y: above + spare / 2 - top * zoom };
}

/** 以鼠标所在的位置为中心缩放，鼠标下面的东西不动。 */
export function zoomAt(camera: Camera, at: Point, times: number): Camera {
  const zoom = clamp(camera.zoom * times, MIN_ZOOM, MAX_ZOOM);
  const ratio = zoom / camera.zoom;
  return { zoom, x: at.x - (at.x - camera.x) * ratio, y: at.y - (at.y - camera.y) * ratio };
}

/** 平滑地移过去一点，seconds 是过了多久。到了就停在那里。 */
export function glide(from: Camera, to: Camera, seconds: number): Camera {
  const part = 1 - Math.exp(-seconds * GLIDE_SPEED);
  const next = { zoom: from.zoom + (to.zoom - from.zoom) * part, x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part };
  const arrived = Math.abs(next.zoom - to.zoom) < 0.0005 && Math.hypot(next.x - to.x, next.y - to.y) < 0.3;
  return arrived ? to : next;
}
