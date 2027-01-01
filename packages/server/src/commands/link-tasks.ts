import { linkProblem, moveBranch, Refusal, type Task, tidySoftLinks } from "@sagnex/domain";
import { openPlace, type RunCommand } from "./command.ts";

/** 连成先后。后一步在别的任务流里时，它和它后面的先移过来（连接-2）。 */
export const linkTasks: RunCommand<"link-tasks"> = (workspace, { fromTaskId, toTaskId, description, emptied }, { now }) => {
  const problem = linkProblem(workspace, fromTaskId, toTaskId);
  if (problem) throw new Refusal(problem);
  const from = openPlace(workspace, "task", fromTaskId).task as Task;
  const to = openPlace(workspace, "task", toTaskId).task as Task;
  const moved = from.streamId === to.streamId ? workspace : moveBranch(workspace, toTaskId, from.streamId, emptied, now);
  const link = { fromTaskId, toTaskId, description: description?.trim() || null, createdAt: now };
  return { workspace: tidySoftLinks({ ...moved, hardLinks: [...moved.hardLinks, link] }, workspace) };
};
