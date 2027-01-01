import { dueState, eventsOf, type HardLink, neighborsOf, type Priority, type Task, type TaskPlace, type TaskStatus, unfinishedBefore, type Workspace, type Ymd } from "@sagnex/domain";
import { useState } from "react";
import { perform } from "@/data/perform";
import { openCard } from "@/data/route";
import { PRIORITY_OPTIONS, STATUS_TEXT } from "@/design";
import { Button, DateField, DrawerSection, DueChip, FieldRow, Hint, IconButton, LinkRow, ListPopover, Segments, StatusField, StatusMark } from "@/ui";
import { AboutDialog } from "./AboutDialog";
import { disconnect, existingItem, newItem, type OnConnect, type Side } from "./connect";
import { NameFields } from "./NameFields";
import { NotesSection } from "./NotesSection";
import { OwnStream } from "./OwnStream";
import { Records } from "./Records";
import { SoftLinks } from "./SoftLinks";

export interface TaskPanelProps {
  workspace: Workspace;
  today: Ymd;
  locked: boolean;
  task: Task;
  onNewTask: (place: TaskPlace) => void;
  onConnect: OnConnect;
}

const STATUS_OPTIONS = (["todo", "in_progress", "paused", "done"] as const).map((status) => ({ value: status, text: STATUS_TEXT[status], status }));

const MAX_REASON = 140;

/** 抽屉-5、抽屉-6：状态和原因一起保存。前一步没做完时照样能改，只在提示里说一句。 */
function changeStatus(workspace: Workspace, { id, status: from }: Task, to: TaskStatus, reason: string): Promise<boolean> {
  const before = to === "in_progress" || to === "done" ? unfinishedBefore(workspace, id) : [];
  const names = before.length > 1 ? `有 ${before.length} 个前一步` : `前一步“${before[0]?.title}”`;
  const text = `已改为“${STATUS_TEXT[to]}”`;
  const input = { id, from, to, desc: reason.trim() || null };
  return perform({ name: "set-task-status", input }, before.length > 0 ? `${text}，${names}还没有做完` : text);
}

function Facts({ task, today, locked }: Pick<TaskPanelProps, "task" | "today" | "locked">) {
  const { id, priority, dueAt, status } = task;
  const setPriority = (to: Priority) => {
    if (to !== priority) void perform({ name: "update-task", input: { id, from: { priority }, to: { priority: to } } }, "优先级已改");
  };
  const setDue = (to: Ymd | null) => {
    const input = { id, from: { dueAt }, to: { dueAt: to } };
    if (to !== dueAt) void perform({ name: "update-task", input }, to ? "截止日期已改" : "已清除截止日期");
  };
  return (
    <>
      <FieldRow label="优先级">
        <Segments label="优先级" value={priority} options={PRIORITY_OPTIONS} onChange={setPriority} disabled={locked} />
      </FieldRow>
      <FieldRow label="截止日期">
        <DateField label="截止日期" value={dueAt} today={today} onChange={setDue} disabled={locked} />
        {dueAt && status !== "done" && dueState(dueAt, today) !== "later" && <DueChip due={dueAt} today={today} />}
      </FieldRow>
    </>
  );
}

const saveAbout = (link: HardLink) => (to: string | null) => ({ name: "update-link" as const, input: { fromTaskId: link.fromTaskId, toTaskId: link.toTaskId, from: link.description, to } });

const SIDES = { before: "前一步", after: "后一步" };

/** 前一步或后一步：打开、写说明、断开、添加（连接-1、连接-3、连接-5）。 */
function Steps({ workspace, task, locked, onNewTask, onConnect, side }: Omit<TaskPanelProps, "today"> & { side: Side }) {
  const tasks = neighborsOf(workspace, task.id)[side];
  const cardId = workspace.streams.find((stream) => stream.id === task.streamId)?.cardId ?? "";
  const name = SIDES[side];
  const add = (
    <ListPopover
      title={`添加${name}`}
      side="end"
      groups={[{ items: [newItem(task.id, side, "新建一个", onNewTask), existingItem(workspace, task.id, side, "选已有的任务", onConnect)] }]}
      trigger={(props) => (
        <Button {...props} small icon="plus" aria-label={`添加${name}`}>
          添加
        </Button>
      )}
    />
  );
  const [editing, setEditing] = useState<string | null>(null);
  const linkTo = (id: string) => workspace.hardLinks.find((link) => (side === "before" ? link.fromTaskId === id && link.toTaskId === task.id : link.fromTaskId === task.id && link.toTaskId === id));
  const edited = editing && linkTo(editing);
  const cut = (id: string) => (side === "before" ? disconnect(workspace, id, task.id) : disconnect(workspace, task.id, id));
  return (
    <DrawerSection title={name} count={tasks.length} action={!locked && add}>
      {tasks.length === 0 && <Hint>{side === "before" ? "没有，直接挂在任务流下面" : "没有"}</Hint>}
      {tasks.map(({ id, title, status }) => (
        <LinkRow key={id} lead={<StatusMark status={status} />} text={title} sub={linkTo(id)?.description ?? ""} onOpen={() => openCard(cardId, { type: "task", id })}>
          {!locked && (
            <>
              <IconButton icon="edit" label="写先后说明" onClick={() => setEditing(id)} />
              <IconButton icon="unlink" label="断开" onClick={() => cut(id)} />
            </>
          )}
        </LinkRow>
      ))}
      {edited && <AboutDialog title="先后说明" label="为什么要先做前一个？可以不写" value={edited.description} commandFor={saveAbout(edited)} onClose={() => setEditing(null)} />}
    </DrawerSection>
  );
}

export function TaskPanel(props: TaskPanelProps) {
  const { workspace, task, today, locked } = props;
  const target = { type: "task", id: task.id } as const;
  const events = eventsOf(workspace, task.id);
  const stream = workspace.streams.find((row) => row.id === task.streamId);
  return (
    <>
      <NameFields target={target} title={task.title} description={task.description} locked={locked} />
      <StatusField
        value={task.status}
        options={STATUS_OPTIONS}
        question={(to) => `为什么改成“${STATUS_TEXT[to]}”`}
        maxLength={MAX_REASON}
        disabled={locked}
        onConfirm={(to, reason) => changeStatus(workspace, task, to, reason)}
      />
      <Records events={events} today={today} />
      <Facts task={task} today={today} locked={locked} />
      <Steps {...props} side="before" />
      <Steps {...props} side="after" />
      {stream && <OwnStream workspace={workspace} task={task} stream={stream} locked={locked} />}
      <SoftLinks workspace={workspace} target={target} locked={locked} onConnect={props.onConnect} />
      <NotesSection workspace={workspace} target={target} today={today} locked={locked} />
    </>
  );
}
