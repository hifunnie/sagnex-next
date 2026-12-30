import { Refusal, removalProblem, without } from "@sagnex/domain";
import { openPlace, type RunCommand } from "./command.ts";

/** 删除没有任务的任务流，连同备注和软关联（流-6）。 */
export const deleteStream: RunCommand<"delete-stream"> = (workspace, { id }) => {
  openPlace(workspace, "stream", id);
  const problem = removalProblem(workspace, "stream", id);
  if (problem) throw new Refusal(problem);
  return { workspace: without(workspace, new Set([id])) };
};
