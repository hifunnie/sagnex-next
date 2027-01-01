import { absorbStream, joinProblem, Refusal, type Target } from "@sagnex/domain";
import type { RunCommand } from "./command.ts";

/** 把整条任务流接到一个任务后面，它的节点由这个任务代替（连接-6、连接-7）。 */
export const attachStream: RunCommand<"attach-stream"> = (workspace, { taskId, streamId, description }, context) => {
  const into: Target = { type: "task", id: taskId };
  const problem = joinProblem(workspace, into, { type: "stream", id: streamId });
  if (problem) throw new Refusal(problem);
  return { workspace: absorbStream(workspace, streamId, into, context, description?.trim() || null) };
};
