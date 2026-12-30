import type { Workspace } from "../model/workspace.ts";

type Rows = Pick<Workspace, "streams" | "tasks" | "statusEvents">;

function openTasks(ws: Rows, cardId: string) {
  const open = new Set(ws.streams.filter((row) => row.cardId === cardId && row.archivedAt === null).map((row) => row.id));
  return ws.tasks.filter((task) => open.has(task.streamId));
}

/** 一张卡片里正在进行的任务，“暂停整张卡片”就是暂停它们。 */
export function runningTasks(ws: Rows, cardId: string): string[] {
  return openTasks(ws, cardId).flatMap((task) => (task.status === "in_progress" ? [task.id] : []));
}

/** 最近一次一起暂停、现在还停着的任务。之后单独改过状态的不算。 */
export function pausedTogether(ws: Rows, cardId: string): { batchId: string; taskIds: string[] } | null {
  const eventsOf = Map.groupBy(ws.statusEvents, (event) => event.taskId);
  const latest = openTasks(ws, cardId)
    .filter((task) => task.status === "paused")
    .flatMap((task) => (eventsOf.get(task.id) ?? []).toSorted((a, b) => b.seq - a.seq).slice(0, 1))
    .filter((event) => event.batchId !== null)
    .toSorted((a, b) => (a.occurredAt > b.occurredAt ? -1 : 1));
  const batchId = latest[0]?.batchId;
  if (!batchId) return null;
  return { batchId, taskIds: latest.filter((event) => event.batchId === batchId).map((event) => event.taskId) };
}
