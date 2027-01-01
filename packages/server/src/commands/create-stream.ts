import type { Stream, Task } from "@sagnex/domain";
import { openPlace, type RunCommand } from "./command.ts";

/** 每个任务晚 1 毫秒，页面才会按写的次序排。 */
const later = (now: string, by: number) => new Date(Date.parse(now) + by).toISOString();

/** 新建任务流，可以同时写几个没有先后的任务，一起撤销（流-1）。 */
export const createStream: RunCommand<"create-stream"> = (workspace, { id, cardId, title, description, tasks }, { now }) => {
  if (workspace.streams.some((stream) => stream.id === id)) return { workspace };
  openPlace(workspace, "card", cardId);
  const made = { description: null, createdAt: now, updatedAt: now, rev: 1 };
  const stream: Stream = { ...made, id, cardId, title: title.trim(), description: description?.trim() || null, archivedAt: null };
  const added = tasks.map((task, index): Task => {
    const at = later(now, index);
    return { ...made, id: task.id, streamId: id, title: task.title.trim(), status: "todo", priority: "normal", dueAt: null, completedAt: null, createdAt: at, updatedAt: at };
  });
  return { workspace: { ...workspace, streams: [...workspace.streams, stream], tasks: [...workspace.tasks, ...added] } };
};
