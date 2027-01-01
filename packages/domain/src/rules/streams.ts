import type { HardLink, Note, SoftLink, Stream, Task, Workspace } from "../model/workspace.ts";
import { connectedGroups, inOrder, tasksAfter, wouldLoop } from "./order.ts";
import { placeOf } from "./place.ts";
import { without } from "./removal.ts";
import { isOwnTask, linkEnds, pairKey, type Target } from "./soft-links.ts";

/** 两个任务为什么不能连成先后。可以连时为 null。 */
export function linkProblem(ws: Workspace, fromId: string, toId: string): string | null {
  const from = placeOf(ws, "task", fromId);
  const to = placeOf(ws, "task", toId);
  if (!from || !to) return "要连接的任务已经不在了。";
  if (from.archived || to.archived) return "已归档的内容不能修改，请先恢复。";
  if (from.card.id !== to.card.id) return "只能连接同一张卡片里的任务。";
  if (ws.hardLinks.some((link) => link.fromTaskId === fromId && link.toTaskId === toId)) return "这两个任务已经连好了。";
  return wouldLoop(ws.hardLinks, fromId, toId) ? "这样连，先后顺序会绕成一圈。" : null;
}

/** 任务流和它自己里面的任务的关联有哪些。以前建的留着，变成这样的才去掉。 */
const ownLinks = (ws: Workspace, links: readonly SoftLink[]) => new Set(links.filter((link) => isOwnTask(ws, ...linkEnds(link))).map((link) => link.id));

/** 合并、连接或移动以后，去掉不再成立的软关联：指向自己、变成任务流和它里面的任务、两端已经有先后、重复的（关联-4）。 */
export function tidySoftLinks(ws: Workspace, before: Workspace): Workspace {
  const streamOf = new Map(ws.tasks.map((task) => [task.id, task.streamId]));
  const seen = new Set<string>();
  const [own, ownBefore] = [ownLinks(ws, ws.softLinks), ownLinks(before, before.softLinks)];
  const softLinks = ws.softLinks.filter((link) => {
    const { fromId, toId } = link;
    const sameStream = streamOf.has(fromId) && streamOf.get(fromId) === streamOf.get(toId);
    const ordered = sameStream && inOrder(ws.hardLinks, fromId, toId);
    const repeated = seen.size === seen.add(pairKey(link)).size;
    const becameOwn = own.has(link.id) && !ownBefore.has(link.id);
    return fromId !== toId && !becameOwn && !ordered && !repeated;
  });
  return { ...ws, softLinks };
}

const setStream = (ws: Workspace, ids: ReadonlySet<string>, streamId: string, now: string): Workspace => ({
  ...ws,
  tasks: ws.tasks.map((task) => (ids.has(task.id) ? { ...task, streamId, updatedAt: now, rev: task.rev + 1 } : task)),
});

/** 两条任务流之间为什么不能硬连接。a、b 至少有一个是任务流。可以时为 null（流-4、流-8、矩阵-4）。 */
export function joinProblem(ws: Workspace, a: Target, b: Target): string | null {
  const [from, to] = [placeOf(ws, a.type, a.id), placeOf(ws, b.type, b.id)];
  if (!from || !to) return "要连接的内容已经不在了。";
  if (from.archived || to.archived) return "已归档的内容不能修改，请先恢复。";
  if (from.stream?.id === to.stream?.id) return a.type === b.type ? "不能并入自己。" : "它本来就在这条任务流里。";
  return from.card.id === to.card.id ? null : "只能连接同一张卡片里的内容。";
}

/** 一条任务流的第一批任务：没有前一步的。 */
export const firstTasks = (ws: Workspace, streamId: string): Task[] => ws.tasks.filter((task) => task.streamId === streamId && ws.hardLinks.every((link) => link.toTaskId !== task.id));

export interface StreamChange {
  now: string;
  newId: () => string;
}

/** 节点消失时，写过的内容都转给 into：名称和说明合成一条备注，没有名称的任务流直接用这个名称（连接-7）。 */
function handOver(ws: Workspace, drop: Stream, into: Target, { now, newId }: StreamChange): Workspace {
  const heir = into.type === "stream" && ws.streams.find((row) => row.id === into.id && !row.title);
  const named = heir && drop.title ? { ...heir, title: drop.title, updatedAt: now, rev: heir.rev + 1 } : null;
  const content = [!named && drop.title && `来自任务流“${drop.title}”`, drop.description].filter(Boolean).join("\n");
  const note: Note = { id: newId(), targetType: into.type, targetId: into.id, content, createdAt: now, updatedAt: null, rev: 1 };
  const notes = ws.notes.map((row) => (row.targetId === drop.id ? { ...row, targetType: into.type, targetId: into.id, rev: row.rev + 1 } : row));
  const softLinks = ws.softLinks.map((row) => {
    if (row.fromId !== drop.id && row.toId !== drop.id) return row;
    const from = row.fromId === drop.id && { fromType: into.type, fromId: into.id };
    const to = row.toId === drop.id && { toType: into.type, toId: into.id };
    return { ...row, ...from, ...to, updatedAt: now, rev: row.rev + 1 };
  });
  return {
    ...ws,
    streams: ws.streams.filter((row) => row.id !== drop.id).map((row) => (row.id === named?.id ? named : row)),
    notes: content ? [...notes, note] : notes,
    softLinks,
  };
}

/** 把整条任务流 dropId 接到 into 上，它的节点由 into 代替。into 是任务时，第一批任务都接在它后面（连接-6）。 */
export function absorbStream(ws: Workspace, dropId: string, into: Target, change: StreamChange, description: string | null = null): Workspace {
  const drop = ws.streams.find((row) => row.id === dropId);
  const streamId = placeOf(ws, into.type, into.id)?.stream?.id;
  if (!drop || !streamId || streamId === dropId) return ws;
  const { now } = change;
  const first = into.type === "task" ? firstTasks(ws, dropId) : [];
  const moved = setStream(ws, new Set(ws.tasks.filter((task) => task.streamId === dropId).map((task) => task.id)), streamId, now);
  const hardLinks = [...ws.hardLinks, ...first.map((task) => ({ fromTaskId: into.id, toTaskId: task.id, description, createdAt: now }))];
  return tidySoftLinks(handOver({ ...moved, hardLinks }, drop, into, change), ws);
}

export interface Branch {
  /** 这个任务和它后面的全部任务 */
  ids: Set<string>;
  /** 从外面指进来的先后，搬走时断开 */
  cut: HardLink[];
  /** 搬走后原来那条空不空 */
  empties: boolean;
}

/** 以一个任务为根的那一枝（连接-2）。 */
export function branchOf(ws: Workspace, taskId: string): Branch {
  const streamId = ws.tasks.find((task) => task.id === taskId)?.streamId;
  const ids = tasksAfter(ws.hardLinks, taskId);
  return {
    ids,
    cut: ws.hardLinks.filter((link) => ids.has(link.toTaskId) && !ids.has(link.fromTaskId)),
    empties: ws.tasks.every((task) => task.streamId !== streamId || ids.has(task.id)),
  };
}

/** 把一枝搬到另一条任务流，断开留在原处的前一步。原来那条空了，按选择留着或删除，什么都没写的自动消失（连接-2、流-7、流-8）。 */
export function moveBranch(ws: Workspace, taskId: string, streamId: string, emptied: "keep" | "delete", now: string): Workspace {
  const oldId = ws.tasks.find((task) => task.id === taskId)?.streamId ?? "";
  const { ids, cut, empties } = branchOf(ws, taskId);
  const moved = tidySoftLinks({ ...setStream(ws, ids, streamId, now), hardLinks: ws.hardLinks.filter((link) => !cut.includes(link)) }, ws);
  return empties && (emptied === "delete" || isBlankStream(moved, oldId)) ? without(moved, new Set([oldId])) : moved;
}

/** 让一个任务单独成一条时，跟着一起移走的全部任务：和它连在一起的。整条都连在一起、不能拆时为 null（流-5）。 */
export function splitGroup(ws: Workspace, taskId: string): string[] | null {
  const streamId = ws.tasks.find((task) => task.id === taskId)?.streamId;
  const inside = ws.tasks.filter((task) => task.streamId === streamId).map((task) => task.id);
  const ids = connectedGroups(inside, ws.hardLinks).find((group) => group.includes(taskId)) ?? [];
  return ids.length < inside.length ? ids : null;
}

/** 把几个任务移到另一条任务流，备注和软关联跟着任务走。 */
export const moveTasks = (ws: Workspace, ids: readonly string[], streamId: string, now: string): Workspace => tidySoftLinks(setStream(ws, new Set(ids), streamId, now), ws);

/** 没有名称、说明、备注和软关联的任务流。空了就自动消失（流-7）。 */
export function isBlankStream(ws: Workspace, streamId: string): boolean {
  const stream = ws.streams.find((row) => row.id === streamId);
  const used =
    stream?.title ||
    stream?.description ||
    ws.notes.some((note) => note.targetId === streamId) ||
    ws.softLinks.some((link) => link.fromId === streamId || link.toId === streamId);
  return !used;
}
