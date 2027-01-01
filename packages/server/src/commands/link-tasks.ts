import { linkProblem, mergeStreams, Refusal, type Task, tidySoftLinks } from "@sagnex/domain";
import { openPlace, type RunCommand } from "./command.ts";

/** 连成先后。两个任务在不同任务流时，后一步的任务流并入前一步的。 */
export const linkTasks: RunCommand<"link-tasks"> = (workspace, { fromTaskId, toTaskId, description }, { now }) => {
  const problem = linkProblem(workspace, fromTaskId, toTaskId);
  if (problem) throw new Refusal(problem);
  const from = openPlace(workspace, "task", fromTaskId).task as Task;
  const to = openPlace(workspace, "task", toTaskId).task as Task;
  const merged = mergeStreams(workspace, from.streamId, to.streamId, now);
  const link = { fromTaskId, toTaskId, description: description?.trim() || null, createdAt: now };
  return { workspace: tidySoftLinks({ ...merged, hardLinks: [...merged.hardLinks, link] }, workspace) };
};
