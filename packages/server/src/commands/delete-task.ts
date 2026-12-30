import { breaksWithout, joiningLinks, splitStream, type Task, without, type Workspace } from "@sagnex/domain";
import { openPlace, type RunCommand } from "./command.ts";

/** 最后一个任务删除后，没有名称、说明、备注和软关联的任务流自动消失（流-7）。 */
function dropBlankStream(workspace: Workspace, streamId: string): Workspace {
  const stream = workspace.streams.find((row) => row.id === streamId);
  const used =
    stream?.title ||
    stream?.description ||
    workspace.tasks.some((task) => task.streamId === streamId) ||
    workspace.notes.some((note) => note.targetId === streamId) ||
    workspace.softLinks.some((link) => link.fromId === streamId || link.toId === streamId);
  return used ? workspace : { ...workspace, streams: workspace.streams.filter((row) => row !== stream) };
}

/**
 * 删除任务，连同备注、状态记录、硬连接和软关联（任务-5）。
 * 剩下的会断开时，按选择接上或断开（任务-6）。只有前一步或只有后一步时没有可接的，仍会拆开。
 */
export const deleteTask: RunCommand<"delete-task"> = (workspace, { id, rest }, { now, newId }) => {
  const { streamId } = openPlace(workspace, "task", id).task as Task;
  const joins = rest === "join" && breaksWithout(workspace, id) ? joiningLinks(workspace, id, now) : [];
  const left = without(workspace, new Set([id]));
  const linked = { ...left, hardLinks: [...left.hardLinks, ...joins] };
  return { workspace: dropBlankStream(splitStream(linked, { streamId, now, newId }), streamId) };
};
