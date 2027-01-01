import { type Priority, type TaskPlace, type Workspace, type Ymd } from "@sagnex/domain";
import { useState } from "react";
import { perform } from "@/data/perform";
import { openCard } from "@/data/route";
import { useToday } from "@/data/use-today";
import { PRIORITY_OPTIONS, STATUS_TEXT } from "@/design";
import { DateField, FieldRow, Segments, TextArea, TextField } from "@/ui";
import { FormDialog } from "./FormDialog";

const START_OPTIONS = (["todo", "in_progress"] as const).map((status) => ({ value: status, text: STATUS_TEXT[status], status }));

export interface CreateTaskDialogProps {
  workspace: Workspace;
  cardId: string;
  /** 从哪个“+”点开就放在哪里 */
  place: TaskPlace;
  onClose: () => void;
}

/** 标题下面写明放在哪里。 */
function whereOf({ streams, tasks }: Workspace, place: TaskPlace): string {
  if (place.kind === "in-stream") return `放进“${streams.find((stream) => stream.id === place.streamId)?.title ?? "未命名任务流"}”`;
  const title = tasks.find((task) => task.id === place.taskId)?.title ?? "";
  return place.kind === "after" ? `接在“${title}”后面` : `放在“${title}”前面`;
}

/** 顶-8：新建任务，完成后在抽屉里打开它。 */
export function CreateTaskDialog({ workspace, cardId, place, onClose }: CreateTaskDialogProps) {
  const today = useToday();
  const [id] = useState(() => crypto.randomUUID());
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [note, setNote] = useState("");
  const [status, setStatus] = useState<"todo" | "in_progress">("todo");
  const [priority, setPriority] = useState<Priority>("normal");
  const [dueAt, setDueAt] = useState<Ymd | null>(null);
  const submit = () => {
    const input = { id, title, description: description.trim() || null, note: note.trim() || null, place, status, priority, dueAt };
    return perform({ name: "create-task", input }, "任务已新建", () => {
      onClose();
      openCard(cardId, { type: "task", id });
    });
  };
  return (
    <FormDialog title="新建任务" about={whereOf(workspace, place)} action="新建" ready={title.trim() !== ""} onSubmit={submit} onClose={onClose}>
      <TextField label="名称" value={title} onChange={setTitle} placeholder="具体的一步" />
      <TextArea label="说明，可以不写" value={description} onChange={setDescription} />
      <TextArea label="备注，可以不写" value={note} onChange={setNote} />
      <div>
        <FieldRow label="状态">
          <Segments label="状态" value={status} options={START_OPTIONS} onChange={setStatus} />
        </FieldRow>
        <FieldRow label="优先级">
          <Segments label="优先级" value={priority} options={PRIORITY_OPTIONS} onChange={setPriority} />
        </FieldRow>
        <FieldRow label="截止日期">
          <DateField label="截止日期" value={dueAt} today={today} onChange={setDueAt} />
        </FieldRow>
      </div>
    </FormDialog>
  );
}
