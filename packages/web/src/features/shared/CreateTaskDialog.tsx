import { type Priority, type TaskPlace, type Workspace, type Ymd } from "@sagnex/domain";
import { useState } from "react";
import { perform } from "@/data/perform";
import { openCard } from "@/data/route";
import { useToday } from "@/data/use-today";
import { PRIORITY_OPTIONS, STATUS_TEXT } from "@/design";
import { DateField, FieldRow, Segments, TextArea, TextField } from "@/ui";
import { FormDialog } from "./FormDialog";
import { PlacePicker } from "./PlacePicker";

const START_OPTIONS = (["todo", "in_progress"] as const).map((status) => ({ value: status, text: STATUS_TEXT[status], status }));

export interface CreateTaskDialogProps {
  workspace: Workspace;
  cardId: string;
  /** 一开始选好的位置。默认单独一条新的任务流 */
  place?: TaskPlace;
  onClose: () => void;
}

/** 顶-5：新建任务，完成后在抽屉里打开它。 */
export function CreateTaskDialog({ workspace, cardId, place: start, onClose }: CreateTaskDialogProps) {
  const today = useToday();
  const [id] = useState(() => crypto.randomUUID());
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [place, setPlace] = useState<TaskPlace>(start ?? { kind: "new-stream", cardId });
  const [status, setStatus] = useState<"todo" | "in_progress">("todo");
  const [priority, setPriority] = useState<Priority>("normal");
  const [dueAt, setDueAt] = useState<Ymd | null>(null);
  const submit = () => {
    const input = { id, title, description: description.trim() || null, place, status, priority, dueAt };
    return perform({ name: "create-task", input }, "任务已新建", () => {
      onClose();
      openCard(cardId, { type: "task", id });
    });
  };
  return (
    <FormDialog title="新建任务" action="新建" ready={title.trim() !== ""} onSubmit={submit} onClose={onClose}>
      <TextField label="名称" value={title} onChange={setTitle} placeholder="具体的一步" />
      <TextArea label="说明，可以不写" value={description} onChange={setDescription} />
      <div>
        <FieldRow label="放在哪里">
          <PlacePicker workspace={workspace} cardId={cardId} value={place} onChange={setPlace} />
        </FieldRow>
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
