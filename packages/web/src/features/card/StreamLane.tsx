import {
  type DetailStream,
  foldDone,
  latestReason,
  notesOf,
  softLinksOf,
  type Task,
  type TaskPlace,
  type Workspace,
  type Ymd,
} from "@sagnex/domain";
import { type ReactNode, useMemo } from "react";
import { perform } from "@/data/perform";
import { openCard, pickInCard, type Target } from "@/data/route";
import { AddButton, Button, EmptySlot, FlowMap, type FlowNode, FoldedTasks, Hint, Lane, ListPopover, PlusButton, StreamNode, TaskNode } from "@/ui";
import { existingItem, newItem, type OnConnect } from "./connect";
import { StreamMenu } from "./StreamMenu";

export interface LaneActions {
  onNewTask: (place: TaskPlace) => void;
  onConnect: OnConnect;
  onShowDone: () => void;
}

export interface StreamLaneProps extends LaneActions {
  workspace: Workspace;
  lane: DetailStream;
  today: Ymd;
  open: Target | null;
  /** 第几次从别处跳过来，0 表示不是（抽屉-13） */
  jump: number;
  showDone: boolean;
  /** 卡片已归档，连“恢复”也不能单独做 */
  cardArchived: boolean;
}

/** 详情-10：接着做什么。 */
function TaskPlus({ workspace, taskId, onNewTask, onConnect }: { workspace: Workspace; taskId: string } & Pick<LaneActions, "onNewTask" | "onConnect">) {
  const items = [
    newItem(taskId, "after", "新建后一步", onNewTask),
    newItem(taskId, "before", "新建前一步", onNewTask),
    existingItem(workspace, taskId, "after", "连到已有的", onConnect),
  ];
  return <ListPopover title="接着做什么" groups={[{ items }]} trigger={(props) => <PlusButton {...props} />} />;
}

/** 先后图。已完成的收起时，连在一起的合成“✓ 数字”（详情-7）。 */
function LaneMap({ workspace, lane, today, open, jump, showDone, onNewTask, onConnect, onShowDone, locked, root }: StreamLaneProps & { locked: boolean; root: ReactNode }) {
  const shown = useMemo(
    () => (showDone ? { tasks: lane.tasks, folds: [], links: lane.links.map((link) => ({ from: link.fromTaskId, to: link.toTaskId })) } : foldDone(lane)),
    [showDone, lane],
  );
  // 收起来的一组有自己的编号，所以连着它的线找不到说明，也就不加圆点（详情-26）。
  const links = useMemo(() => {
    const abouts = new Map(lane.links.map((link) => [`${link.fromTaskId} ${link.toTaskId}`, link.description]));
    return shown.links.map(({ from, to }) => ({ from, to, about: abouts.get(`${from} ${to}`) ?? null }));
  }, [shown, lane]);
  const selectedId = open?.type === "task" ? open.id : null;
  const nodeOf = (task: Task): FlowNode => {
    const target = { type: "task", id: task.id } as const;
    const counts = { notes: notesOf(workspace, "task", task.id).length, links: softLinksOf(workspace, target).length };
    const content = (
      <TaskNode
        task={{ ...task, due: task.dueAt, reason: latestReason(workspace, task.id), ...counts }}
        today={today}
        selected={task.id === selectedId}
        arrived={jump > 0}
        onOpen={() => pickInCard(lane.stream.cardId, target)}
        plus={!locked && <TaskPlus workspace={workspace} taskId={task.id} onNewTask={onNewTask} onConnect={onConnect} />}
      />
    );
    return { id: task.id, tall: Boolean(task.description), content };
  };
  const addFirst = () => onNewTask({ kind: "in-stream", streamId: lane.stream.id });
  const nodes: FlowNode[] = [
    ...shown.tasks.map(nodeOf),
    ...shown.folds.map(({ id, count }) => ({ id, folded: true, content: <FoldedTasks count={count} onOpen={onShowDone} /> })),
    ...(lane.tasks.length === 0 ? [{ id: "empty", content: locked ? <Hint>没有任务</Hint> : <EmptySlot onClick={addFirst}>添加第一个任务</EmptySlot> }] : []),
  ];
  return <FlowMap root={{ id: lane.stream.id, content: root }} nodes={nodes} links={links} selectedId={selectedId} jump={jump} />;
}

/** 名称右边：能改时是“···”，单独归档的是“恢复”。 */
function LaneAction({ workspace, lane: { stream, tasks }, open, cardArchived }: StreamLaneProps) {
  const { id, cardId } = stream;
  if (cardArchived) return null;
  if (stream.archivedAt !== null) {
    const restore = () => void perform({ name: "set-archived", input: { type: "stream", id, archived: false } }, "任务流已恢复");
    return (
      <Button small icon="undo" onClick={restore}>
        恢复
      </Button>
    );
  }
  const closeIfInside = () => {
    if (open && [id, ...tasks.map((task) => task.id)].includes(open.id)) openCard(cardId);
  };
  return <StreamMenu workspace={workspace} stream={stream} onLeave={closeIfInside} />;
}

/** 一条任务流：左边是它自己的节点，右边是先后图（详情-2、详情-17）。 */
export function StreamLane(props: StreamLaneProps) {
  const { workspace, lane, open, jump, cardArchived, onNewTask } = props;
  const { stream, summary } = lane;
  const locked = cardArchived || stream.archivedAt !== null;
  const target = { type: "stream", id: stream.id } as const;
  const selected = open?.type === "stream" && open.id === stream.id;
  const counts = { notes: notesOf(workspace, "stream", stream.id).length, links: softLinksOf(workspace, target).length };
  const root = (
    <StreamNode
      stream={{ ...summary, ...counts, title: stream.title, description: stream.description }}
      selected={selected}
      arrived={jump > 0}
      onOpen={() => pickInCard(stream.cardId, target)}
      action={<LaneAction {...props} />}
      plus={!locked && <AddButton onClick={() => onNewTask({ kind: "in-stream", streamId: stream.id })} />}
    />
  );
  return (
    <Lane label={stream.title ?? "未命名任务流"} selected={selected} jump={jump}>
      <LaneMap {...props} locked={locked} root={root} />
    </Lane>
  );
}
