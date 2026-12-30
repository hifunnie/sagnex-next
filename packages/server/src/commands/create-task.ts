import { Refusal, type StatusEvent, type Stream, type Task, type TaskPlace, type Workspace } from "@sagnex/domain";
import { type CommandContext, openPlace, type RunCommand } from "./command.ts";

interface Spot {
  streamId: string;
  /** 需要新建的任务流 */
  stream?: Stream;
}

function findSpot(workspace: Workspace, place: TaskPlace, { now, newId }: CommandContext): Spot {
  if (place.kind === "new-stream") {
    openPlace(workspace, "card", place.cardId);
    const made = { title: null, description: null, archivedAt: null, createdAt: now, updatedAt: now, rev: 1 };
    const stream = { ...made, id: newId(), cardId: place.cardId };
    return { streamId: stream.id, stream };
  }
  if (place.kind === "empty-stream") {
    openPlace(workspace, "stream", place.streamId);
    if (workspace.tasks.some((task) => task.streamId === place.streamId)) {
      throw new Refusal("这条任务流里已经有任务了，请选择接在哪个任务前后。");
    }
    return { streamId: place.streamId };
  }
  const { task } = openPlace(workspace, "task", place.taskId);
  return { streamId: (task as Task).streamId };
}

function linksFor(place: TaskPlace, id: string, now: string) {
  if (place.kind === "after") return [{ fromTaskId: place.taskId, toTaskId: id, createdAt: now }];
  if (place.kind === "before") return [{ fromTaskId: id, toTaskId: place.taskId, createdAt: now }];
  return [];
}

/** 新建任务，按选的位置放好。单独放时，随它产生一条未命名的任务流（流-1）。 */
export const createTask: RunCommand<"create-task"> = (workspace, { place, ...input }, context) => {
  if (workspace.tasks.some((task) => task.id === input.id)) return { workspace };
  const { now, newId } = context;
  const { streamId, stream } = findSpot(workspace, place, context);
  const task: Task = { ...input, title: input.title.trim(), streamId, completedAt: null, createdAt: now, updatedAt: now, rev: 1 };
  const started: StatusEvent = {
    id: newId(),
    taskId: task.id,
    seq: 1,
    fromStatus: "todo",
    toStatus: task.status,
    desc: null,
    occurredAt: now,
    batchId: null,
    rev: 1,
  };
  return {
    workspace: {
      ...workspace,
      streams: stream ? [...workspace.streams, stream] : workspace.streams,
      tasks: [...workspace.tasks, task],
      hardLinks: [...workspace.hardLinks, ...linksFor(place, task.id, now)],
      statusEvents: task.status === "todo" ? workspace.statusEvents : [...workspace.statusEvents, started],
    },
  };
};
