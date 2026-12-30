import type { PastStatus } from "@sagnex/domain";
import type { MapNode } from "./layout";

/*
 * 过去-3：哪些任务写出名称，最多写多宽。
 * 图缩小时任务靠得近，名称的字却不缩小，所以放得下才写。
 */

/** 胶囊里圆点和左右留白一共多宽 */
export const CAPSULE_ROOM = 38;
export const CAPSULE_HEIGHT = 29;
const MAX_NAME = 240;
/** 差不多 4 个字 */
const MIN_NAME = 56;
/** 上下两行名称之间至少空这么多 */
const ROW_SPACE = 5;
const SCREEN_EDGE = 8;

/** 名称能写多宽：不盖住同一行两边的任务，也不伸到底的外面。旁边也写着名称时，一人一半。 */
export function nameRoom({ beside, inside }: MapNode, zoom: number, isNamed: (id: string) => boolean): number {
  const halves = beside.map(({ id, away }) => (isNamed(id) ? (away * zoom) / 2 - 4 : away * zoom - 14));
  return Math.min(MAX_NAME, Math.min(inside * zoom - 8, ...halves) * 2 - CAPSULE_ROOM);
}

/** 字幕正说到的任务，名称尽量写全，只是不伸出画面。x 是它在画面的哪里。 */
export const spokenRoom = (x: number, width: number) => Math.max(MIN_NAME, Math.min(MAX_NAME, (Math.min(x, width - x) - SCREEN_EDGE) * 2 - CAPSULE_ROOM));

/** 正在进行的，放得下就写名称；字幕正说到的总是写。 */
export function namedTasks(nodes: ReadonlyMap<string, MapNode>, status: ReadonlyMap<string, PastStatus>, spoken: string | null, zoom: number): Set<string> {
  const wants = (id: string) => id === spoken || status.get(id) === "in_progress";
  const fits = (node: MapNode) => node.apart * zoom >= CAPSULE_HEIGHT + ROW_SPACE && nameRoom(node, zoom, wants) >= MIN_NAME;
  return new Set([...nodes.values()].filter((node) => node.id === spoken || (wants(node.id) && fits(node))).map((node) => node.id));
}
