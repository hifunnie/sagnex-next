import { absorbStream, joinProblem, Refusal, type Target } from "@sagnex/domain";
import type { RunCommand } from "./command.ts";

/** 把一条任务流并入另一条，不加先后（流-4、连接-7）。 */
export const mergeStreams: RunCommand<"merge-streams"> = (workspace, { id, intoId }, context) => {
  const into: Target = { type: "stream", id: intoId };
  const problem = joinProblem(workspace, into, { type: "stream", id });
  if (problem) throw new Refusal(problem);
  return { workspace: absorbStream(workspace, id, into, context) };
};
