import { moveTasks, Refusal, splitGroup, type Stream } from "@sagnex/domain";
import { openPlace, type RunCommand } from "./command.ts";

/** 把一个任务和跟它连在一起的，移到一条新的任务流。备注和软关联跟着任务走（流-5）。 */
export const splitStream: RunCommand<"split-stream"> = (workspace, { id, taskId, title }, { now }) => {
  if (workspace.streams.some((stream) => stream.id === id)) return { workspace };
  const { card } = openPlace(workspace, "task", taskId);
  const group = splitGroup(workspace, taskId);
  if (!group) throw new Refusal("这条任务流里的任务都连在一起，请先断开前一步或后一步。");
  const stream: Stream = { id, cardId: card.id, title: title.trim(), description: null, archivedAt: null, createdAt: now, updatedAt: now, rev: 1 };
  return { workspace: moveTasks({ ...workspace, streams: [...workspace.streams, stream] }, group, id, now) };
};
