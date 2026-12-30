import type { HardLink, Scope, Workspace } from "../model/workspace.ts";
import { connectedGroups } from "./order.ts";

/** 删除后会少掉什么。会少掉备注或状态记录时，要先说明再确认（总-4、任务-5）。 */
export interface Losses {
  notes: number;
  statusEvents: number;
  softLinks: number;
}

/** 删除一项内容会连带删掉多少备注、状态记录和软关联。卡片和任务流连同里面空的任务流一起算。 */
export function lossesOf(ws: Workspace, type: Scope, id: string): Losses {
  const gone = new Set([id]);
  if (type === "card") for (const stream of ws.streams) if (stream.cardId === id) gone.add(stream.id);
  return {
    notes: ws.notes.filter((note) => gone.has(note.targetId)).length,
    statusEvents: ws.statusEvents.filter((event) => gone.has(event.taskId)).length,
    softLinks: ws.softLinks.filter((link) => gone.has(link.fromId) || gone.has(link.toId)).length,
  };
}

/** 为什么不能删除卡片或任务流。里面没有任务才能删，已归档的任务流里也不能有（卡片-8、流-6）。 */
export function removalProblem(ws: Workspace, type: "card" | "stream", id: string): string | null {
  const inside = new Set(ws.streams.filter((stream) => (type === "card" ? stream.cardId : stream.id) === id).map((stream) => stream.id));
  return ws.tasks.some((task) => inside.has(task.streamId)) ? "有任务时只能归档，不能删除。" : null;
}

/** 从数据里拿掉几项内容，连同写在上面的备注、状态记录和各种连接。 */
export function without(ws: Workspace, ids: ReadonlySet<string>): Workspace {
  return {
    ...ws,
    cards: ws.cards.filter((row) => !ids.has(row.id)),
    streams: ws.streams.filter((row) => !ids.has(row.id)),
    tasks: ws.tasks.filter((row) => !ids.has(row.id)),
    statusEvents: ws.statusEvents.filter((row) => !ids.has(row.taskId)),
    hardLinks: ws.hardLinks.filter((row) => !ids.has(row.fromTaskId) && !ids.has(row.toTaskId)),
    softLinks: ws.softLinks.filter((row) => !ids.has(row.fromId) && !ids.has(row.toId)),
    notes: ws.notes.filter((row) => !ids.has(row.targetId)),
    cardTags: ws.cardTags.filter((row) => !ids.has(row.cardId)),
  };
}

/** 删除任务后，把每个前一步直接连到每个后一步，还缺哪些连接。已经连着的不重复。 */
export function joiningLinks(ws: Workspace, taskId: string, now: string): HardLink[] {
  const before = ws.hardLinks.filter((link) => link.toTaskId === taskId).map((link) => link.fromTaskId);
  const after = ws.hardLinks.filter((link) => link.fromTaskId === taskId).map((link) => link.toTaskId);
  const linked = new Set(ws.hardLinks.map((link) => `${link.fromTaskId} ${link.toTaskId}`));
  return before
    .flatMap((fromTaskId) => after.map((toTaskId) => ({ fromTaskId, toTaskId, createdAt: now })))
    .filter((link) => !linked.has(`${link.fromTaskId} ${link.toTaskId}`));
}

/** 删除任务后，剩下的分成几部分。 */
export function partsWithout(ws: Workspace, taskId: string): number {
  const streamId = ws.tasks.find((task) => task.id === taskId)?.streamId;
  const rest = ws.tasks.filter((task) => task.streamId === streamId && task.id !== taskId).map((task) => task.id);
  return connectedGroups(rest, without(ws, new Set([taskId])).hardLinks).length;
}

/** 删除任务后，剩下的会不会断开。会断开时才需要选“接上”还是“断开”（任务-6）。 */
export const breaksWithout = (ws: Workspace, taskId: string): boolean => partsWithout(ws, taskId) > 1;

/** 断开一处先后以后，这条任务流分成几部分（连接-3、连接-4）。 */
export function partsUnlinked(ws: Workspace, fromTaskId: string, toTaskId: string): number {
  const streamId = ws.tasks.find((task) => task.id === fromTaskId)?.streamId;
  const inside = ws.tasks.filter((task) => task.streamId === streamId).map((task) => task.id);
  return connectedGroups(inside, ws.hardLinks.filter((link) => link.fromTaskId !== fromTaskId || link.toTaskId !== toTaskId)).length;
}
