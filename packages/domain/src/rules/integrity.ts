import type { Scope, StatusEvent, Task, Workspace } from "../model/workspace.ts";
import { connectedGroups, hasLoop } from "./order.ts";
import { pairKey } from "./soft-links.ts";
import { tagKey } from "./tag-name.ts";

type Check = (workspace: Workspace) => string[];

const idsOf = (rows: readonly { id: string }[]) => new Set(rows.map((row) => row.id));

function repeated(label: string, keys: string[]): string[] {
  const seen = new Set<string>();
  return keys.filter((key) => seen.size === seen.add(key).size).map((key) => `${label}重复：${key}`);
}

/** 只写编号，不写名称：这些说明会进日志（日志-4）。 */
function repeatedNames(tags: Workspace["tags"]): string[] {
  const seen = new Set<string>();
  return tags.filter(({ name }) => seen.size === seen.add(tagKey(name)).size).map(({ id }) => `标签名称重复：${id}`);
}

const checkUnique: Check = (ws) => [
  ...repeated("卡片编号", ws.cards.map((row) => row.id)),
  ...repeated("任务流编号", ws.streams.map((row) => row.id)),
  ...repeated("任务编号", ws.tasks.map((row) => row.id)),
  ...repeated("状态记录编号", ws.statusEvents.map((row) => row.id)),
  ...repeated("备注编号", ws.notes.map((row) => row.id)),
  ...repeated("标签编号", ws.tags.map((row) => row.id)),
  ...repeatedNames(ws.tags),
  ...repeated("筛选编号", ws.savedFilters.map((row) => row.id)),
  ...repeated("软关联编号", ws.softLinks.map((row) => row.id)),
  ...repeated("软关联", ws.softLinks.map(pairKey)),
  ...repeated("硬连接", ws.hardLinks.map((row) => `${row.fromTaskId} → ${row.toTaskId}`)),
  ...repeated("卡片标签", ws.cardTags.map((row) => `${row.cardId} ${row.tagId}`)),
];

const checkReferences: Check = (ws) => {
  const known: Record<Scope | "tag", Set<string>> = {
    card: idsOf(ws.cards),
    stream: idsOf(ws.streams),
    task: idsOf(ws.tasks),
    tag: idsOf(ws.tags),
  };
  const missing = (owner: string, type: Scope | "tag", id: string) =>
    known[type].has(id) ? [] : [`${owner}指向不存在的内容：${id}`];
  return [
    ...ws.streams.flatMap((row) => missing(`任务流 ${row.id} `, "card", row.cardId)),
    ...ws.tasks.flatMap((row) => missing(`任务 ${row.id} `, "stream", row.streamId)),
    ...ws.statusEvents.flatMap((row) => missing(`状态记录 ${row.id} `, "task", row.taskId)),
    ...ws.hardLinks.flatMap((row) => [
      ...missing("硬连接", "task", row.fromTaskId),
      ...missing("硬连接", "task", row.toTaskId),
    ]),
    ...ws.softLinks.flatMap((row) => [
      ...missing(`软关联 ${row.id} `, row.fromType, row.fromId),
      ...missing(`软关联 ${row.id} `, row.toType, row.toId),
    ]),
    ...ws.notes.flatMap((row) => missing(`备注 ${row.id} `, row.targetType, row.targetId)),
    ...ws.cardTags.flatMap((row) => [
      ...missing("卡片标签", "card", row.cardId),
      ...missing("卡片标签", "tag", row.tagId),
    ]),
  ];
};

/** 状态记录要一条接一条，最后一条与任务现在的状态一致。 */
function historyProblem(task: Task, events: readonly StatusEvent[]): string | null {
  let status: Task["status"] = "todo";
  let time = task.createdAt;
  for (const [index, event] of events.entries()) {
    if (event.seq !== index + 1) return "序号不连续";
    if (event.fromStatus !== status || event.toStatus === status) return "前后状态接不上";
    if (event.occurredAt < time) return "时间倒退";
    status = event.toStatus;
    time = event.occurredAt;
  }
  if (status !== task.status) return "最后一条与任务现在的状态不一致";
  const completedAt = status === "done" ? time : null;
  return task.completedAt === completedAt ? null : "完成时间不一致";
}

const checkHistory: Check = (ws) => {
  const eventsOf = Map.groupBy(ws.statusEvents, (event) => event.taskId);
  return ws.tasks.flatMap((task) => {
    const events = (eventsOf.get(task.id) ?? []).toSorted((a, b) => a.seq - b.seq);
    const problem = historyProblem(task, events);
    return problem ? [`任务「${task.title}」的状态记录有问题：${problem}`] : [];
  });
};

const checkOrder: Check = (ws) => {
  const streamOf = new Map(ws.tasks.map((task) => [task.id, task.streamId]));
  const crossing = ws.hardLinks.filter((link) => streamOf.get(link.fromTaskId) !== streamOf.get(link.toTaskId));
  if (crossing.length > 0) return [`有 ${crossing.length} 条硬连接跨了任务流`];
  const tasksOf = Map.groupBy(ws.tasks, (task) => task.streamId);
  const linksOf = Map.groupBy(ws.hardLinks, (link) => streamOf.get(link.fromTaskId));
  return [...tasksOf].flatMap(([streamId, tasks]) => {
    const links = linksOf.get(streamId) ?? [];
    const groups = connectedGroups(
      tasks.map((task) => task.id),
      links,
    );
    return [
      ...(hasLoop(links) ? [`任务流 ${streamId} 的先后顺序绕成了一圈`] : []),
      ...(groups.length > 1 ? [`任务流 ${streamId} 里有任务没有连在一起`] : []),
    ];
  });
};

const checkSoftLinks: Check = (ws) => {
  const streamOf = new Map(ws.tasks.map((task) => [task.id, task.streamId]));
  return ws.softLinks.flatMap(({ id, fromId, toId }) => {
    const sameStream = streamOf.has(fromId) && streamOf.get(fromId) === streamOf.get(toId);
    return fromId === toId || sameStream ? [`软关联 ${id} 连接了自己或同一条任务流里的任务`] : [];
  });
};

/** 检查整份数据前后是否对得上，返回所有问题。没有问题时是空数组。 */
export function findProblems(workspace: Workspace): string[] {
  const broken = [checkUnique, checkReferences].flatMap((check) => check(workspace));
  if (broken.length > 0) return broken;
  return [checkHistory, checkOrder, checkSoftLinks].flatMap((check) => check(workspace));
}
