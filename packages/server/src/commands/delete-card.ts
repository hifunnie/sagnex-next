import { Refusal, removalProblem, without } from "@sagnex/domain";
import { openPlace, type RunCommand } from "./command.ts";

/** 删除没有任务的卡片，连同空任务流、备注和软关联（卡片-8）。 */
export const deleteCard: RunCommand<"delete-card"> = (workspace, { id }) => {
  openPlace(workspace, "card", id);
  const problem = removalProblem(workspace, "card", id);
  if (problem) throw new Refusal(problem);
  const streams = workspace.streams.filter((row) => row.cardId === id).map((row) => row.id);
  return { workspace: without(workspace, new Set([id, ...streams])) };
};
