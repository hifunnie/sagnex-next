import { groupOf, isBlankStream, moveProblem, moveTasks, Refusal, type Task, without } from "@sagnex/domain";
import { openPlace, type RunCommand } from "./command.ts";

/** 把任务和跟它连在一起的移到另一条任务流。原来那条空了，按选择留着或删除，什么都没写的自动消失（流-7、流-8）。 */
export const moveTask: RunCommand<"move-task"> = (workspace, { id, streamId, emptied }, { now }) => {
  const problem = moveProblem(workspace, id, streamId);
  if (problem) throw new Refusal(problem);
  const { streamId: oldId } = openPlace(workspace, "task", id).task as Task;
  const { ids, rest } = groupOf(workspace, id);
  const moved = moveTasks(workspace, ids, streamId, now);
  const drop = rest === 0 && (emptied === "delete" || isBlankStream(moved, oldId));
  return { workspace: drop ? without(moved, new Set([oldId])) : moved };
};
