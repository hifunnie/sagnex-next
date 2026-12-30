import { type Card, runningTasks, type Workspace } from "@sagnex/domain";
import { useState } from "react";
import { perform } from "@/data/perform";
import { TextField } from "@/ui";
import { FormDialog } from "./FormDialog";

const MAX_REASON = 140;

/** 卡片-6：把正在进行的任务一起暂停，可以写一个共同的原因。 */
export function PauseCardDialog({ workspace, card, onClose }: { workspace: Workspace; card: Card; onClose: () => void }) {
  const [reason, setReason] = useState("");
  const count = runningTasks(workspace, card.id).length;
  const submit = () => perform({ name: "pause-card", input: { id: card.id, desc: reason.trim() || null } }, `已暂停 ${count} 个任务`, onClose);
  return (
    <FormDialog title="整卡暂停" action="暂停" onSubmit={submit} onClose={onClose}>
      <p>
        会把“{card.title}”里正在进行的 {count} 个任务一起暂停，之后可以一起恢复。
      </p>
      <TextField label="原因，可以不写" value={reason} onChange={setReason} maxLength={MAX_REASON} />
    </FormDialog>
  );
}
