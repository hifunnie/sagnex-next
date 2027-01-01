import type { Scope, SoftLink, Workspace } from "../model/workspace.ts";
import { connectedGroups, inOrder, wouldLoop } from "./order.ts";
import { placeOf } from "./place.ts";
import { isOwnTask, linkEnds, pairKey } from "./soft-links.ts";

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

const joined = (...parts: (string | null)[]) => parts.filter(Boolean).join("\n") || null;

/** 把 dropId 并入 keepId：任务、备注和软关联都移过去。keepId 没有名称时用另一条的。 */
export function mergeStreams(ws: Workspace, keepId: string, dropId: string, now: string): Workspace {
  const drop = ws.streams.find((row) => row.id === dropId);
  if (!drop || keepId === dropId) return ws;
  const moved = (type: Scope, id: string) => (type === "stream" && id === dropId ? keepId : id);
  const tasks = ws.tasks.map((row) =>
    row.streamId === dropId ? { ...row, streamId: keepId, updatedAt: now, rev: row.rev + 1 } : row,
  );
  const softLinks = ws.softLinks.map((row) => {
    const fromId = moved(row.fromType, row.fromId);
    const toId = moved(row.toType, row.toId);
    if (fromId === row.fromId && toId === row.toId) return row;
    return { ...row, fromId, toId, updatedAt: now, rev: row.rev + 1 };
  });
  const keep = (row: Workspace["streams"][number]) => ({
    ...row,
    title: row.title || drop.title,
    description: joined(row.description, drop.description),
    updatedAt: now,
    rev: row.rev + 1,
  });
  return tidySoftLinks({
    ...ws,
    streams: ws.streams.filter((row) => row !== drop).map((row) => (row.id === keepId ? keep(row) : row)),
    tasks,
    notes: ws.notes.map((row) =>
      moved(row.targetType, row.targetId) === row.targetId ? row : { ...row, targetId: keepId, rev: row.rev + 1 },
    ),
    softLinks,
  }, ws);
}

/** 为什么不能把 id 并入 intoId（流-4）。可以时为 null。 */
export function mergeProblem(ws: Workspace, id: string, intoId: string): string | null {
  const from = placeOf(ws, "stream", id);
  const into = placeOf(ws, "stream", intoId);
  if (!from || !into) return "要合并的任务流已经不在了。";
  if (from.archived || into.archived) return "已归档的内容不能修改，请先恢复。";
  if (id === intoId) return "不能并入自己。";
  return from.card.id === into.card.id ? null : "只能并入同一张卡片里的任务流。";
}

/** 和一个任务连在一起的全部任务，包括它自己。移动时一起走。rest 是同一条任务流里剩下几个。 */
export function groupOf(ws: Workspace, taskId: string): { ids: string[]; rest: number } {
  const streamId = ws.tasks.find((task) => task.id === taskId)?.streamId;
  const inside = ws.tasks.filter((task) => task.streamId === streamId).map((task) => task.id);
  const ids = connectedGroups(inside, ws.hardLinks).find((group) => group.includes(taskId)) ?? [];
  return { ids, rest: inside.length - ids.length };
}

/** 让一个任务单独成一条时，跟着一起移走的全部任务。它和整条都连在一起、不能拆时为 null（流-5）。 */
export function splitGroup(ws: Workspace, taskId: string): string[] | null {
  const { ids, rest } = groupOf(ws, taskId);
  return rest > 0 ? ids : null;
}

/** 为什么不能把任务移到 streamId（流-8）。可以时为 null。 */
export function moveProblem(ws: Workspace, taskId: string, streamId: string): string | null {
  const from = placeOf(ws, "task", taskId);
  const into = placeOf(ws, "stream", streamId);
  if (!from || !into) return "要移动的内容已经不在了。";
  if (from.archived || into.archived) return "已归档的内容不能修改，请先恢复。";
  if (from.stream?.id === streamId) return "它本来就在这条任务流里。";
  return from.card.id === into.card.id ? null : "只能移到同一张卡片里的任务流。";
}

/** 把几个任务移到另一条任务流，备注和软关联跟着任务走。 */
export function moveTasks(ws: Workspace, ids: readonly string[], streamId: string, now: string): Workspace {
  const tasks = ws.tasks.map((task) => (ids.includes(task.id) ? { ...task, streamId, updatedAt: now, rev: task.rev + 1 } : task));
  return tidySoftLinks({ ...ws, tasks }, ws);
}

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
