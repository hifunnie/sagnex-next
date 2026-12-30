import { randomUUID } from "node:crypto";
import { Refusal, type Task, type Workspace } from "@sagnex/domain";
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

/** 在卡片里建一条任务流和它的全部任务。先后规则由现有操作检查。 */
export function buildStream(workspace: Workspace, apply: Apply, cardId: string, { title, description, tasks: plans }: StreamPlan): Workspace {
  const rows = plans.map(newTask);
  const ids: string[] = rows.map((row) => row.id);
  let next = workspace;
  for (const [index, [first, ...others]] of orderOf(plans, ids).entries()) {
    const row = rows[index] as (typeof rows)[number];
    next = apply(next, "create-task", { ...row, place: first ? { kind: "after", taskId: first } : { kind: "new-stream", cardId } });
    for (const id of others) next = apply(next, "link-tasks", { fromTaskId: id, toTaskId: row.id });
  }
  const streamIds = new Set(next.tasks.filter((task: Task) => ids.includes(task.id)).map((task) => task.streamId));
  const [streamId] = streamIds;
  if (!streamId || streamIds.size > 1) throw new Refusal(`任务流“${title ?? plans[0]?.title}”里有任务没和其他任务连起来，请补上先后，或分成几条任务流。`);
  const from = { title: null, description: null };
  return apply(next, "update-stream", { id: streamId, from, to: { title: title ?? null, description: description ?? null } });
}
