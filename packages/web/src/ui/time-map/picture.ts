import type { Paint } from "@/design";
import type { Point, Size } from "../pack";
import type { Camera } from "./camera";
import type { TimeLayout } from "./layout";
import type { LinkLine, LinkMotion } from "./link-lines";
import type { Motion } from "./motion";

export type Pen = CanvasRenderingContext2D;

export interface MapLink {
  id: string;
  /** 关联说明 */
  text: string | null;
  /** 两端连着哪张卡片、连到哪个任务。没有任务时停在卡片边缘 */
  ends: readonly [LinkEnd, LinkEnd];
}
export interface LinkEnd {
  cardId: string;
  taskId: string | null;
  name: string;
}

export interface Picture {
  layout: TimeLayout;
  /** 每张卡片的底，提前连好，不用每一帧重新算 */
  shapes: readonly Path2D[];
  /** 每条先后的整条线，次序和 layout.wires 相同，也是提前连好 */
  wires: readonly Path2D[];
  glow: CanvasImageSource;
  motion: Motion;
  lines: readonly LinkLine[];
  linkMotion: ReadonlyMap<string, LinkMotion>;
  /** 每个任务的名称 */
  titles: ReadonlyMap<string, string>;
  /** 卡片名称右边的小字 */
  hints: ReadonlyMap<string, string>;
  /** 每张卡片有多亮：正在做的亮，其他的退到后面 */
  lit: ReadonlyMap<string, number>;
  /** 只看一张卡片时，别的卡片有多清楚 */
  clearOf: (cardId: string) => number;
  camera: Camera;
  size: Size;
  ratio: number;
  hovered: string | null;
  /** 字幕正说到的任务 */
  spoken: string | null;
  /** 每个胶囊画出来有多宽。画的时候记下，鼠标才知道点没点到 */
  widths: Map<string, number>;
  /** 过了几秒，用来呼吸和流动。减少动画时一直是 null */
  time: number | null;
  paint: Paint;
}

const BREATH_SECONDS = 6;
/** 动-2：-1 到 1，慢慢来回 */
export const breathOf = (time: number | null, phase: number) => (time === null ? 0 : Math.sin((time / BREATH_SECONDS) * Math.PI * 2 + phase));

/** 每个任务错开一点，不会一起呼吸 */
export const phaseOf = ({ x, y }: Point) => (x * 0.013 + y * 0.021) % (Math.PI * 2);

const cut = new Map<string, string>();
const CUT_LIMIT = 3000;

/** 太长的文字在末尾写“…”。同样的结果记下来，不用每一帧重新量。 */
export function shorten(pen: Pen, text: string, room: number): string {
  const key = `${pen.font}|${Math.round(room)}|${text}`;
  const known = cut.get(key);
  if (known !== undefined) return known;
  const letters = Array.from(text);
  let shown = text;
  while (letters.length > 1 && pen.measureText(shown).width > room) {
    letters.pop();
    shown = `${letters.join("").trimEnd()}…`;
  }
  if (cut.size > CUT_LIMIT) cut.clear();
  cut.set(key, shown);
  return shown;
}
