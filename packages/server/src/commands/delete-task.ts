import { isBlankStream, joiningLinks, type Task, without } from "@sagnex/domain";
import { openPlace, type RunCommand } from "./command.ts";

/** 删除任务，连同备注、状态记录、硬连接和软关联（任务-5）。前面和后面都有任务时，按选择接上或断开（任务-6）。最后一个任务删除后，什么都没写的任务流自动消失（流-7）。 */
export const deleteTask: RunCommand<"delete-task"> = (workspace, { id, rest }, { now }) => {
  const { streamId } = openPlace(workspace, "task", id).task as Task;
  const joins = rest === "join" ? joiningLinks(workspace, id, now) : [];
  const left = without(workspace, new Set([id]));
  const empty = left.tasks.every((task) => task.streamId !== streamId) && isBlankStream(left, streamId);
  const kept = empty ? without(left, new Set([streamId])) : left;
  return { workspace: { ...kept, hardLinks: [...kept.hardLinks, ...joins] } };
};
