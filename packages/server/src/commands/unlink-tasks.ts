import { splitStream, type Task } from "@sagnex/domain";
import { openPlace, type RunCommand } from "./command.ts";

/** 断开先后。断开后两边不再相连时，拆成两条任务流。 */
export const unlinkTasks: RunCommand<"unlink-tasks"> = (workspace, { fromTaskId, toTaskId }, { now, newId }) => {
  const { streamId } = openPlace(workspace, "task", fromTaskId).task as Task;
  const hardLinks = workspace.hardLinks.filter((row) => row.fromTaskId !== fromTaskId || row.toTaskId !== toTaskId);
  if (hardLinks.length === workspace.hardLinks.length) return { workspace };
  return { workspace: splitStream({ ...workspace, hardLinks }, { streamId, stayId: fromTaskId, now, newId }) };
};
