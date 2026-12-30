import type { Task } from "@sagnex/domain";
import { openPlace, replaceRow, type RunCommand, updateDated } from "./command.ts";

export const updateTask: RunCommand<"update-task"> = (workspace, { id, from, to }, { now }) => {
  const task = openPlace(workspace, "task", id).task as Task;
  return { workspace: { ...workspace, tasks: replaceRow(workspace.tasks, updateDated(task, from, to, now)) } };
};
