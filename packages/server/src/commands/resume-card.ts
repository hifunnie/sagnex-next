import { pausedTogether, Refusal } from "@sagnex/domain";
import { openPlace, type RunCommand } from "./command.ts";
import { changeStatus } from "./status.ts";

/** 恢复上次一起暂停的任务。之后单独改过状态的不动（卡片-7）。 */
export const resumeCard: RunCommand<"resume-card"> = (workspace, { id }, context) => {
  openPlace(workspace, "card", id);
  const batch = pausedTogether(workspace, id);
  if (!batch) throw new Refusal("没有可以一起恢复的任务。");
  const tasks = workspace.tasks.filter((task) => batch.taskIds.includes(task.id));
  return { workspace: tasks.reduce((ws, task) => changeStatus(ws, { task, to: "in_progress" }, context), workspace) };
};
