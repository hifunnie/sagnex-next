import type { Scope, SoftLink, Task, Workspace } from "../model/workspace.ts";
import { byCreation, connectedGroups, wouldLoop } from "./order.ts";
import { placeOf } from "./place.ts";
import { pairKey } from "./soft-links.ts";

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

/** 去掉不再成立的软关联：指向自己、同一条任务流里的两个任务、重复的。 */
function validSoftLinks(links: readonly SoftLink[], tasks: readonly Task[]): SoftLink[] {
  const streamOf = new Map(tasks.map((task) => [task.id, task.streamId]));
  const seen = new Set<string>();
  return links.filter((link) => {
    const { fromId, toId } = link;
    const sameStream = streamOf.has(fromId) && streamOf.get(fromId) === streamOf.get(toId);
    const repeated = seen.size === seen.add(pairKey(link)).size;
    return fromId !== toId && !sameStream && !repeated;
  });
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
  return {
    ...ws,
    streams: ws.streams.filter((row) => row !== drop).map((row) => (row.id === keepId ? keep(row) : row)),
    tasks,
    notes: ws.notes.map((row) =>
      moved(row.targetType, row.targetId) === row.targetId ? row : { ...row, targetId: keepId, rev: row.rev + 1 },
    ),
    softLinks: validSoftLinks(softLinks, tasks),
  };
}

export interface SplitOptions {
  streamId: string;
  /** 几部分一样多时，这个任务所在的部分留在原来的任务流 */
  stayId?: string | undefined;
  now: string;
  newId: () => string;
}

/** 任务流里有任务没连在一起时拆开：任务最多的部分留下，其余各成一条新的任务流。 */
export function splitStream(ws: Workspace, { streamId, stayId, now, newId }: SplitOptions): Workspace {
  const stream = ws.streams.find((row) => row.id === streamId);
  const tasks = ws.tasks.filter((row) => row.streamId === streamId).toSorted(byCreation);
  const groups = connectedGroups(tasks.map((task) => task.id), ws.hardLinks);
  if (!stream || groups.length < 2) return ws;
  const stays = (group: string[]) => Number(stayId !== undefined && group.includes(stayId));
  const [, ...leaving] = groups.toSorted((a, b) => b.length - a.length || stays(b) - stays(a));
  const added = leaving.map((group) => ({
    group: new Set(group),
    row: { ...stream, id: newId(), title: null, description: null, createdAt: now, updatedAt: now, rev: 1 },
  }));
  return {
    ...ws,
    streams: [...ws.streams, ...added.map(({ row }) => row)],
    tasks: ws.tasks.map((task) => {
      const target = added.find(({ group }) => group.has(task.id));
      return target ? { ...task, streamId: target.row.id, updatedAt: now, rev: task.rev + 1 } : task;
    }),
  };
}
