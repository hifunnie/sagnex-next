import type { Note, Scope, StatusEvent, Workspace } from "../model/workspace.ts";

/** 一个任务的状态记录，新的在前。 */
export function eventsOf(ws: Pick<Workspace, "statusEvents">, taskId: string): StatusEvent[] {
  return ws.statusEvents.filter((event) => event.taskId === taskId).toSorted((a, b) => b.seq - a.seq);
}

/** 任务最近一次状态变化的原因（聚焦-8）。那次没写时为 null，不拿更早的来代替。 */
export function latestReason(ws: Pick<Workspace, "statusEvents">, taskId: string): string | null {
  return eventsOf(ws, taskId)[0]?.desc ?? null;
}

/** 写在某一项上的备注，新的在前。 */
export function notesOf(ws: Pick<Workspace, "notes">, type: Scope, id: string): Note[] {
  return ws.notes
    .filter((note) => note.targetType === type && note.targetId === id)
    .toSorted((a, b) => (a.createdAt > b.createdAt || (a.createdAt === b.createdAt && a.id > b.id) ? -1 : 1));
}
