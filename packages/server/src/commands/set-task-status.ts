import { Refusal, type Task } from "@sagnex/domain";
import { CHANGED_ELSEWHERE, openPlace, type RunCommand } from "./command.ts";
import { changeStatus } from "./status.ts";

export const setTaskStatus: RunCommand<"set-task-status"> = (workspace, { id, from, to, desc }, context) => {
  const task = openPlace(workspace, "task", id).task as Task;
  if (task.status === to) return { workspace };
  if (task.status !== from) throw new Refusal(CHANGED_ELSEWHERE);
  return { workspace: changeStatus(workspace, { task, to, desc: desc?.trim() || null }, context) };
};
