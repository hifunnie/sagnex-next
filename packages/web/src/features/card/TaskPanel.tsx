import { dueState, eventsOf, neighborsOf, type Priority, type Task, type TaskPlace, type TaskStatus, unfinishedBefore, type Workspace, type Ymd } from "@sagnex/domain";
import { perform } from "@/data/perform";
import { openCard } from "@/data/route";
import { PRIORITY_OPTIONS, STATUS_TEXT } from "@/design";
import { Button, DateField, DrawerSection, DueChip, FieldRow, Hint, IconButton, LinkRow, ListPopover, Segments, StatusField, StatusMark } from "@/ui";
import { disconnect, existingItem, newItem, type Side } from "./connect";
import { NameFields } from "./NameFields";
import { NotesSection } from "./NotesSection";
import { Records } from "./Records";
import { SoftLinks } from "./SoftLinks";

export interface TaskPanelProps {
  workspace: Workspace;
  today: Ymd;
  locked: boolean;
  task: Task;
  onNewTask: (place: TaskPlace) => void;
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

const SIDES = { before: "前一步", after: "后一步" };

/** 前一步或后一步：打开、断开、添加（连接-1、连接-3）。 */
function Steps({ workspace, task, locked, onNewTask, side }: Omit<TaskPanelProps, "today"> & { side: Side }) {
  const tasks = neighborsOf(workspace, task.id)[side];
  const cardId = workspace.streams.find((stream) => stream.id === task.streamId)?.cardId ?? "";
  const name = SIDES[side];
  const add = (
    <ListPopover
      title={`添加${name}`}
      side="end"
      groups={[{ items: [newItem(task.id, side, "新建一个", onNewTask), existingItem(workspace, task.id, side, "选已有的任务")] }]}
      trigger={(props) => (
        <Button {...props} small icon="plus" aria-label={`添加${name}`}>
          添加
        </Button>
      )}
    />
  );
  const cut = (id: string) => (side === "before" ? disconnect(workspace, id, task.id) : disconnect(workspace, task.id, id));
  return (
    <DrawerSection title={name} count={tasks.length} action={!locked && add}>
      {tasks.length === 0 && <Hint>没有</Hint>}
      {tasks.map(({ id, title, status }) => (
        <LinkRow key={id} lead={<StatusMark status={status} />} text={title} onOpen={() => openCard(cardId, { type: "task", id })}>
          {!locked && <IconButton icon="unlink" label="断开" onClick={() => cut(id)} />}
        </LinkRow>
      ))}
    </DrawerSection>
  );
}

export function TaskPanel(props: TaskPanelProps) {
  const { workspace, task, today, locked } = props;
  const target = { type: "task", id: task.id } as const;
  const events = eventsOf(workspace, task.id);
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
      <SoftLinks workspace={workspace} target={target} locked={locked} />
      <NotesSection workspace={workspace} target={target} today={today} locked={locked} />
    </>
  );
}
