import { connectionsFrom, joinableStreams, linkableTasks, type Stream, type Target, type Task, type TaskPlace, type Workspace } from "@sagnex/domain";
import { createElement } from "react";
import { perform } from "@/data/perform";
import { type LinkLine, type ListItem, type ListPage, StatusMark } from "@/ui";
import type { Connecting } from "./ConnectDialog";

export type Side = "before" | "after";

/** 断开先后。没有别的前一步了，就说明任务还在这条任务流里（连接-4、详情-12）。 */
export function disconnect(workspace: Workspace, fromTaskId: string, toTaskId: string): void {
  const first = workspace.hardLinks.every((link) => link.toTaskId !== toTaskId || link.fromTaskId === fromTaskId);
  void perform({ name: "unlink-tasks", input: { fromTaskId, toTaskId } }, first ? "已断开，仍在这条任务流里" : "已断开");
}

/** 把一条任务流并入另一条（流-4）。 */
function mergeInto(stream: Stream, into: Stream, onDone?: () => void): void {
  void perform({ name: "merge-streams", input: { id: stream.id, intoId: into.id } }, `已并入“${into.title ?? stream.title ?? "未命名任务流"}”`, onDone);
}

/** 选并入哪一条，只列出能并入的（详情-20）。 */
export const mergePage = (workspace: Workspace, stream: Stream, onDone: () => void): ListPage => ({
  title: "并入哪一条",
  groups: () => [
    {
      items: joinableStreams(workspace, { type: "stream", id: stream.id }).map((into) => ({
        id: into.id,
        text: into.title ?? "未命名任务流",
        icon: "flow" as const,
        onChoose: () => mergeInto(stream, into, onDone),
      })),
    },
  ],
});

/** 拖线的一头：任务，或者任务流自己的节点。 */
export const targetOf = (workspace: Workspace, id: string): Target => ({ type: workspace.streams.some((stream) => stream.id === id) ? "stream" : "task", id });

/** 拖线出去，能连到哪些，各用哪种线：能硬连接的画实线，只能关联的画虚线（详情-15、详情-16）。 */
export const linkLines = (workspace: Workspace, fromId: string): Map<string, LinkLine> =>
  new Map(connectionsFrom(workspace, targetOf(workspace, fromId)).map(({ target, kinds }) => [target.id, kinds[0] === "soft" ? "dashed" : "solid"]));

/** 打开连接弹窗（详情-22）。 */
export type OnConnect = (connecting: Connecting) => void;

/** 选一个已有的任务作前一步或后一步；选后一步时，也可以把别的任务流整条接过来。只列出能连的，选好后写说明（详情-11）。 */
function existingPage(workspace: Workspace, taskId: string, side: Side, onConnect: OnConnect): ListPage {
  const names = new Map(workspace.streams.map((stream) => [stream.id, stream.title ?? "未命名任务流"]));
  const itemOf = (task: Task): ListItem => ({
    id: task.id,
    text: task.title,
    sub: names.get(task.streamId) ?? "",
    lead: createElement(StatusMark, { status: task.status }),
    onChoose: () => {
      const [from, to] = side === "after" ? [taskId, task.id] : [task.id, taskId];
      onConnect({ from: { type: "task", id: from }, to: { type: "task", id: to }, only: "order" });
    },
  });
  const wholeOf = (stream: Stream): ListItem => ({
    id: stream.id,
    text: stream.title ?? "未命名任务流",
    icon: "flow",
    onChoose: () => onConnect({ from: { type: "task", id: taskId }, to: { type: "stream", id: stream.id }, only: "attach" }),
  });
  return {
    title: side === "after" ? "哪个是后一步" : "哪个是前一步",
    search: side === "after" ? "搜索任务或任务流" : "搜索任务",
    empty: "没有可以连的",
    groups: () => [
      { items: linkableTasks(workspace, taskId, side).map(itemOf) },
      { title: "整条任务流", items: side === "after" ? joinableStreams(workspace, { type: "task", id: taskId }).map(wholeOf) : [] },
    ],
  };
}

export const existingItem = (workspace: Workspace, taskId: string, side: Side, text: string, onConnect: OnConnect): ListItem => ({
  id: `existing ${side}`,
  text,
  icon: "merge",
  next: () => existingPage(workspace, taskId, side, onConnect),
});

export const newItem = (taskId: string, side: Side, text: string, onNewTask: (place: TaskPlace) => void): ListItem => ({
  id: `new ${side}`,
  text,
  icon: "plus",
  onChoose: () => onNewTask({ kind: side, taskId }),
});
