import { type Note, type StatusEvent, type Task, type TaskPlace, type Workspace } from "@sagnex/domain";
import { openPlace, type RunCommand } from "./command.ts";

function streamFor(workspace: Workspace, place: TaskPlace): string {
  if (place.kind !== "in-stream") return (openPlace(workspace, "task", place.taskId).task as Task).streamId;
  openPlace(workspace, "stream", place.streamId);
  return place.streamId;
}

function linksFor(place: TaskPlace, id: string, now: string) {
  if (place.kind === "after") return [{ fromTaskId: place.taskId, toTaskId: id, description: null, createdAt: now }];
  if (place.kind === "before") return [{ fromTaskId: id, toTaskId: place.taskId, description: null, createdAt: now }];
  return [];
}

/** 新建任务，放进一条任务流：直接挂在它下面，或接在某个任务前后（任务-1）。 */
export const createTask: RunCommand<"create-task"> = (workspace, { place, note, ...input }, { now, newId }) => {
  if (workspace.tasks.some((task) => task.id === input.id)) return { workspace };
  const streamId = streamFor(workspace, place);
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
  const written: Note[] = note === null ? [] : [{ id: newId(), targetType: "task", targetId: task.id, content: note.trim(), createdAt: now, updatedAt: null, rev: 1 }];
  return {
    workspace: {
      ...workspace,
      notes: [...workspace.notes, ...written],
      tasks: [...workspace.tasks, task],
      hardLinks: [...workspace.hardLinks, ...linksFor(place, task.id, now)],
      statusEvents: task.status === "todo" ? workspace.statusEvents : [...workspace.statusEvents, started],
    },
  };
};
