import type { StatusEvent, Task, TaskStatus, Workspace } from "@sagnex/domain";
import { type CommandContext, openPlace, replaceRow } from "./command.ts";

export interface StatusChange {
  task: Task;
  to: TaskStatus;
  desc?: string | null;
  batchId?: string | null;
}

/** 改一个任务的状态并留下记录。几种会改状态的操作都用它。 */
export function changeStatus(workspace: Workspace, change: StatusChange, { now, newId }: CommandContext): Workspace {
  const { task, to, desc = null, batchId = null } = change;
  openPlace(workspace, "task", task.id);
  const last = workspace.statusEvents.filter((row) => row.taskId === task.id).toSorted((a, b) => b.seq - a.seq)[0];
  // 电脑时间往回调过时，记录的时间也不能倒退。
  const occurredAt = [now, last?.occurredAt ?? task.createdAt].toSorted().at(-1) ?? now;
  const event: StatusEvent = {
    id: newId(),
    taskId: task.id,
    seq: (last?.seq ?? 0) + 1,
    fromStatus: task.status,
    toStatus: to,
    desc,
    occurredAt,
    batchId,
    rev: 1,
  };
  const next: Task = { ...task, status: to, completedAt: to === "done" ? occurredAt : null, updatedAt: now, rev: task.rev + 1 };
  return { ...workspace, tasks: replaceRow(workspace.tasks, next), statusEvents: [...workspace.statusEvents, event] };
}
