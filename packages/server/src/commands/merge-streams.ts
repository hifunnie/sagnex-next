import { mergeProblem, mergeStreams as merge, Refusal } from "@sagnex/domain";
import type { RunCommand } from "./command.ts";

/** 把一条任务流并入另一条，不加先后（流-4）。 */
export const mergeStreams: RunCommand<"merge-streams"> = (workspace, { id, intoId }, { now }) => {
  const problem = mergeProblem(workspace, id, intoId);
  if (problem) throw new Refusal(problem);
  return { workspace: merge(workspace, intoId, id, now) };
};
