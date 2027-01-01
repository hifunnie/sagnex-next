import { openPlace, type RunCommand } from "./command.ts";

/** 断开先后。两个任务仍在原来的任务流里（连接-3）。 */
export const unlinkTasks: RunCommand<"unlink-tasks"> = (workspace, { fromTaskId, toTaskId }) => {
  openPlace(workspace, "task", fromTaskId);
  const hardLinks = workspace.hardLinks.filter((row) => row.fromTaskId !== fromTaskId || row.toTaskId !== toTaskId);
  return { workspace: { ...workspace, hardLinks } };
};
