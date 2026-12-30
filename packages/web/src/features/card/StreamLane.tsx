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
import { useMemo } from "react";
import { perform } from "@/data/perform";
import { openCard, type Target } from "@/data/route";
import { Button, EmptySlot, FlowMap, type FlowNode, FoldedTasks, Hint, Lane, ListPopover, PlusButton, StreamHead, TaskNode } from "@/ui";
import { existingItem, newItem } from "./connect";
import { StreamMenu } from "./StreamMenu";

export interface LaneActions {
  onNewTask: (place: TaskPlace) => void;
  onShowDone: () => void;
}

export interface StreamLaneProps extends LaneActions {
  workspace: Workspace;
  lane: DetailStream;
  today: Ymd;
  open: Target | null;
  showDone: boolean;
  /** 卡片已归档，连“恢复”也不能单独做 */
  cardArchived: boolean;
}

/** 详情-10：接着做什么。 */
function TaskPlus({ workspace, taskId, onNewTask }: { workspace: Workspace; taskId: string; onNewTask: LaneActions["onNewTask"] }) {
  const items = [
    newItem(taskId, "after", "新建后一步", onNewTask),
    newItem(taskId, "before", "新建前一步", onNewTask),
    existingItem(workspace, taskId, "after", "连到已有的任务"),
  ];
  return <ListPopover title="接着做什么" groups={[{ items }]} trigger={(props) => <PlusButton {...props} />} />;
}

/** 先后图。已完成的收起时，连在一起的合成“✓ 数字”（详情-7）。 */
function LaneMap({ workspace, lane, today, open, showDone, onNewTask, onShowDone, locked }: StreamLaneProps & { locked: boolean }) {
  const shown = useMemo(
    () => (showDone ? { tasks: lane.tasks, folds: [], links: lane.links.map((link) => ({ from: link.fromTaskId, to: link.toTaskId })) } : foldDone(lane)),
    [showDone, lane],
  );
  const selectedId = open?.type === "task" ? open.id : null;
  const nodeOf = (task: Task): FlowNode => {
    const target = { type: "task", id: task.id } as const;
    const counts = { notes: notesOf(workspace, "task", task.id).length, links: softLinksOf(workspace, target).length };
    const content = (
      <TaskNode
        task={{ ...task, due: task.dueAt, reason: latestReason(workspace, task.id), ...counts }}
        today={today}
        selected={task.id === selectedId}
        onOpen={() => openCard(lane.stream.cardId, target)}
        plus={!locked && <TaskPlus workspace={workspace} taskId={task.id} onNewTask={onNewTask} />}
      />
    );
    return { id: task.id, tall: Boolean(task.description), content };
  };
  const nodes = [
    ...shown.tasks.map(nodeOf),
    ...shown.folds.map(({ id, count }) => ({ id, folded: true, content: <FoldedTasks count={count} onOpen={onShowDone} /> })),
  ];
  return <FlowMap nodes={nodes} links={shown.links} selectedId={selectedId} />;
}

/** 标题右边：能改时是“···”，单独归档的是“恢复”。 */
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

/** 一条任务流：标题一行，下面是先后图。 */
export function StreamLane(props: StreamLaneProps) {
  const { lane, open, cardArchived, onNewTask } = props;
  const { stream, summary } = lane;
  const locked = cardArchived || stream.archivedAt !== null;
  const empty = locked ? (
    <Hint>没有任务</Hint>
  ) : (
    <EmptySlot onClick={() => onNewTask({ kind: "empty-stream", streamId: stream.id })}>添加第一个任务</EmptySlot>
  );
  return (
    <Lane label={stream.title ?? "未命名任务流"} selected={open?.type === "stream" && open.id === stream.id}>
      <StreamHead
        title={stream.title}
        about={stream.description}
        status={summary.status}
        done={summary.done}
        total={summary.total}
        onOpen={() => openCard(stream.cardId, { type: "stream", id: stream.id })}
      >
        <LaneAction {...props} />
      </StreamHead>
      {summary.total > 0 ? <LaneMap {...props} locked={locked} /> : empty}
    </Lane>
  );
}
