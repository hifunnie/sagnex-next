import { randomUUID } from "node:crypto";
import { Refusal, type Workspace } from "@sagnex/domain";
import type { StreamPlan } from "@sagnex/domain/agent";
import type { Apply } from "../commands/index.ts";

type TaskPlan = StreamPlan["tasks"][number];

export const newTask = ({ title, description, priority, dueAt, status }: Omit<TaskPlan, "key" | "after">) => ({
  id: randomUUID(),
  title,
  description: description?.trim() || null,
  priority,
  dueAt: dueAt ?? null,
  status,
});

/** 每个任务接在哪几个后面。没写时接在上一个后面。 */
function orderOf(plans: readonly TaskPlan[], ids: readonly string[]): string[][] {
  const idOf = new Map<string, string>();
  return plans.map(({ key, after, title }, index) => {
    const previous = ids[index - 1];
    const before = after
      ? after.map((name) => {
          const id = idOf.get(name);
          if (!id) throw new Refusal(`“${title}”要接在“${name}”后面，但前面没有代号是“${name}”的任务。`);
          return id;
        })
      : previous ? [previous] : [];
    if (key) {
      if (idOf.has(key)) throw new Refusal(`代号“${key}”用了两次。`);
      idOf.set(key, ids[index] as string);
    }
    return [...new Set(before)];
  });
}

/** 往一条任务流里加几个任务。没有接在谁后面的，直接挂在任务流下面。先后规则由现有操作检查。 */
export function addToStream(workspace: Workspace, apply: Apply, streamId: string, plans: readonly TaskPlan[]): Workspace {
  const rows = plans.map(newTask);
  const orders = orderOf(plans, rows.map((row) => row.id));
  return rows.reduce((ws, row, index) => {
    const [first, ...others] = orders[index] ?? [];
    const made = apply(ws, "create-task", { ...row, place: first ? { kind: "after", taskId: first } : { kind: "in-stream", streamId } });
    return others.reduce((next, id) => apply(next, "link-tasks", { fromTaskId: id, toTaskId: row.id }), made);
  }, workspace);
}

/** 在卡片里建一条任务流和它的全部任务。 */
export function buildStream(workspace: Workspace, apply: Apply, cardId: string, { title, description, tasks }: StreamPlan): Workspace {
  const id = randomUUID();
  return addToStream(apply(workspace, "create-stream", { id, cardId, title, description: description ?? null }), apply, id, tasks);
}
