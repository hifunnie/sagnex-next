import { joinProblem, moveBranch, Refusal } from "@sagnex/domain";
import type { RunCommand } from "./command.ts";

/** 把任务和它后面的移到另一条任务流，直接挂在它下面（流-8）。 */
export const moveTask: RunCommand<"move-task"> = (workspace, { id, streamId, emptied }, { now }) => {
  const problem = joinProblem(workspace, { type: "stream", id: streamId }, { type: "task", id });
  if (problem) throw new Refusal(problem);
  return { workspace: moveBranch(workspace, id, streamId, emptied, now) };
};
