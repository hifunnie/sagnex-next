import { dragTargets, linkableTasks, partsUnlinked, type Target, type Task, type TaskPlace, type Workspace } from "@sagnex/domain";
import { createElement } from "react";
import { perform } from "@/data/perform";
import { type LinkLine, type ListItem, type ListPage, StatusMark } from "@/ui";

export type Side = "before" | "after";

/** 连成先后。两个任务在不同的任务流里时会合并，要说明（详情-12）。 */
function connect(workspace: Workspace, fromTaskId: string, toTaskId: string): void {
  const [from, to] = [fromTaskId, toTaskId].map((id) => workspace.tasks.find((task) => task.id === id)?.streamId);
  void perform({ name: "link-tasks", input: { fromTaskId, toTaskId } }, from === to ? "已连接" : "已连接，两条任务流合并成一条");
}

/** 断开先后，说明有没有拆开（连接-3、连接-4）。 */
export function disconnect(workspace: Workspace, fromTaskId: string, toTaskId: string): void {
  const parts = partsUnlinked(workspace, fromTaskId, toTaskId);
  void perform({ name: "unlink-tasks", input: { fromTaskId, toTaskId } }, parts > 1 ? `已断开，拆成 ${parts} 条任务流` : "已断开");
}

/** 建立软关联（关联-1）。title 是对方的名称。 */
export function relate(from: Target, to: Target, title: string): void {
  const ends = { fromType: from.type, fromId: from.id, toType: to.type, toId: to.id };
  void perform({ name: "add-soft-link", input: { id: crypto.randomUUID(), ...ends, description: null } }, `已关联“${title}”`);
}

/** 从一个任务拖线出去，能连到哪些，各用哪种线（详情-15、详情-16）。 */
export const linkLines = (workspace: Workspace, taskId: string): Map<string, LinkLine> =>
  new Map(dragTargets(workspace, taskId).map(({ id, sameStream }) => [id, sameStream ? "solid" : "dashed"]));

/** 拖到另一个任务上松手：同一条任务流里直接连，跨任务流时先选是哪种关系（详情-16）。 */
export function dropLink(workspace: Workspace, fromId: string, toId: string): ListPage | null {
  const target = dragTargets(workspace, fromId).find(({ id }) => id === toId);
  if (!target) return null;
  if (target.sameStream) {
    connect(workspace, fromId, toId);
    return null;
  }
  const title = workspace.tasks.find((task) => task.id === toId)?.title ?? "";
  const next: ListItem = { id: "next", text: "作为后一步", sub: "两条任务流合并成一条", icon: "merge", onChoose: () => connect(workspace, fromId, toId) };
  const soft: ListItem = {
    id: "soft",
    text: "只是有关联",
    sub: "两条任务流不变",
    icon: "link",
    onChoose: () => relate({ type: "task", id: fromId }, { type: "task", id: toId }, title),
  };
  return { title: `连到“${title}”`, groups: [{ items: target.soft ? [next, soft] : [next] }] };
}

/** 选一个已有的任务作前一步或后一步。只列出能连的（详情-11）。 */
function existingPage(workspace: Workspace, taskId: string, side: Side): ListPage {
  const names = new Map(workspace.streams.map((stream) => [stream.id, stream.title ?? "未命名任务流"]));
  const itemOf = (task: Task): ListItem => ({
    id: task.id,
    text: task.title,
    sub: names.get(task.streamId) ?? "",
    lead: createElement(StatusMark, { status: task.status }),
    onChoose: () => (side === "after" ? connect(workspace, taskId, task.id) : connect(workspace, task.id, taskId)),
  });
  return {
    title: side === "after" ? "哪个是后一步" : "哪个是前一步",
    search: "搜索任务",
    empty: "没有可以连的任务",
    groups: () => [{ items: linkableTasks(workspace, taskId, side).map(itemOf) }],
  };
}

export const existingItem = (workspace: Workspace, taskId: string, side: Side, text: string): ListItem => ({
  id: `existing ${side}`,
  text,
  icon: "merge",
  next: () => existingPage(workspace, taskId, side),
});

export const newItem = (taskId: string, side: Side, text: string, onNewTask: (place: TaskPlace) => void): ListItem => ({
  id: `new ${side}`,
  text,
  icon: "plus",
  onChoose: () => onNewTask({ kind: side, taskId }),
});
