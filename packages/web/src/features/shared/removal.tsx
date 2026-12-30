import { type AnyCommand, lossesOf, type Scope, type Workspace } from "@sagnex/domain";
import { perform } from "@/data/perform";
import { FormDialog } from "./FormDialog";

/** 会一起删掉什么，例如“2 条备注、1 个关联”。什么都没有时为空。 */
export function lossText(workspace: Workspace, type: Scope, id: string): string {
  const { notes, statusEvents, softLinks } = lossesOf(workspace, type, id);
  const parts = [notes > 0 && `${notes} 条备注`, statusEvents > 0 && `${statusEvents} 条状态记录`, softLinks > 0 && `${softLinks} 个关联`];
  return parts.filter(Boolean).join("、");
}

/** 总-4：会删掉备注或状态记录的，先说明再确认；其他的直接做，做完可以撤销。 */
export function needsWarning(workspace: Workspace, type: Scope, id: string): boolean {
  const { notes, statusEvents } = lossesOf(workspace, type, id);
  return notes + statusEvents > 0;
}

export interface Removal {
  type: "card" | "stream";
  id: string;
  title: string;
}

const NAMES = { card: "卡片", stream: "任务流" };

/** 删除空的卡片或任务流（卡片-8、流-6）。 */
export function remove({ type, id }: Removal, onDone: () => void): Promise<boolean> {
  const command: AnyCommand = type === "card" ? { name: "delete-card", input: { id } } : { name: "delete-stream", input: { id } };
  return perform(command, `${NAMES[type]}已删除`, onDone);
}

export function RemoveDialog({ workspace, removal, onDone, onClose }: { workspace: Workspace; removal: Removal; onDone: () => void; onClose: () => void }) {
  const submit = () =>
    remove(removal, () => {
      onClose();
      onDone();
    });
  return (
    <FormDialog title={`删除${NAMES[removal.type]}`} action="删除" kind="danger-fill" onSubmit={submit} onClose={onClose}>
      <p>
        删除“{removal.title}”，会一起删掉 {lossText(workspace, removal.type, removal.id)}。
      </p>
    </FormDialog>
  );
}
