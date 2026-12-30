import type { ServiceView, StoredBackup } from "@sagnex/domain";
import { useState } from "react";
import { deleteBackups, downloadStored, pinBackup } from "@/data/services";
import { useToday } from "@/data/use-today";
import { formatMoment } from "@/design";
import { FormDialog } from "@/features/shared/FormDialog";
import { reasonOf } from "@/features/shared/PasswordDialog";
import { useRestore } from "@/features/shared/RestoreBackup";
import { describeBackup, useBackups } from "@/features/shared/stored-backups";
import { Button, Checkbox, EmptyRow, IconButton, ProblemNote, SettingGroup, SettingRow, showProblem } from "@/ui";
import { stockText, submitted } from "./text";
import { useGradual } from "@/ui/use-gradual";

/** 先画这么多行，其余的接着分批画 */
const STEP = 40;

interface DeleteDialogProps {
  service: ServiceView;
  chosen: readonly StoredBackup[];
  /** 删完以后一份都不剩 */
  all: boolean;
  onDeleted: () => void;
  onClose: () => void;
}

/** 备份-39：写明删几份、删了找不回来，和需要特别留意的。 */
function DeleteDialog({ service: { id, name }, chosen, all, onDeleted, onClose }: DeleteDialogProps) {
  const [others, pinned] = [chosen.filter(({ own }) => !own).length, chosen.filter((backup) => backup.pinned).length];
  const close = () => {
    onDeleted();
    onClose();
  };
  const submit = () => submitted(() => deleteBackups(id, chosen.map((backup) => backup.name)), { done: `删掉了 ${chosen.length} 份备份`, onClose: close });
  return (
    <FormDialog title={`删除 ${chosen.length} 份备份`} action="删除" kind="danger-fill" onSubmit={submit} onClose={onClose}>
      <p>会从“{name}”里删掉，删了找不回来。现在的内容不受影响。</p>
      {others > 0 && <p>其中 {others} 份是另一台电脑存的，删掉以后那台电脑也用不了。</p>}
      {pinned > 0 && <p>其中 {pinned} 份标了“一直保留”。</p>}
      {all && <p>删完以后，这里一份备份都没有了。</p>}
    </FormDialog>
  );
}

interface FileActionsProps {
  service: ServiceView;
  backup: StoredBackup;
  busy: boolean;
  onRestore: () => void;
  onDelete: () => void;
  onChanged: () => void;
}

function FileActions({ service: { id }, backup: { name, own, pinned, reason }, busy, onRestore, onDelete, onChanged }: FileActionsProps) {
  const tell = (error: unknown) => showProblem(reasonOf(error));
  return (
    <>
      {/* 恢复前、更新前存的本来就不会自动清理 */}
      {own && !reason && <IconButton icon="pin" label={pinned ? "取消一直保留" : "一直保留"} aria-pressed={pinned} onClick={() => void pinBackup(id, name, !pinned).then(onChanged, tell)} />}
      <Button small disabled={busy} onClick={onRestore}>
        恢复
      </Button>
      <IconButton icon="download" label="下载" onClick={() => void downloadStored(id, name).catch(tell)} />
      <IconButton icon="trash" label="删除" onClick={onDelete} />
    </>
  );
}

/** 勾选了哪些。null 表示现在不是多选。 */
type Chosen = ReadonlySet<string> | null;

interface ToolsProps {
  backups: readonly StoredBackup[];
  chosen: Chosen;
  onChoose: (chosen: Chosen) => void;
  onDelete: () => void;
}

/** 列表上面的一行：一共几份，或者选了几份、要做什么。 */
function Tools({ backups, chosen, onChoose, onDelete }: ToolsProps) {
  if (chosen === null) {
    const bytes = backups.reduce<number | null>((sum, backup) => (sum === null || backup.bytes === null ? null : sum + backup.bytes), 0);
    return (
      <SettingRow title={stockText({ count: backups.length, bytes })}>
        <Button small onClick={() => onChoose(new Set())}>
          多选
        </Button>
      </SettingRow>
    );
  }
  const all = chosen.size === backups.length;
  return (
    <SettingRow title={`选了 ${chosen.size} 份`}>
      <Button small onClick={() => onChoose(new Set(all ? [] : backups.map(({ name }) => name)))}>
        {all ? "全不选" : "全选"}
      </Button>
      <Button small kind="danger" disabled={chosen.size === 0} onClick={onDelete}>
        删除
      </Button>
      <Button small onClick={() => onChoose(null)}>
        取消
      </Button>
    </SettingRow>
  );
}

function Files({ service, backups, onChanged }: { service: ServiceView; backups: readonly StoredBackup[]; onChanged: () => void }) {
  const today = useToday();
  const [chosen, setChosen] = useState<Chosen>(null);
  const [deleting, setDeleting] = useState<ReadonlySet<string> | null>(null);
  // 恢复之前会在这台电脑上多存一份，要重新读。
  const { busy, pick, dialogs } = useRestore(onChanged);
  const shown = useGradual(backups.length, STEP);
  // 选好以后，列表可能变了，只算还在的。
  const still = chosen && new Set(backups.map(({ name }) => name).filter((name) => chosen.has(name)));
  const toggle = (name: string, on: boolean) => {
    const next = new Set(still);
    if (on) next.add(name);
    else next.delete(name);
    setChosen(next);
  };
  const targets = backups.filter(({ name }) => deleting?.has(name));
  if (backups.length === 0) return <EmptyRow>这里还没有备份。</EmptyRow>;
  return (
    <>
      <SettingGroup>
        <Tools backups={backups} chosen={still} onChoose={setChosen} onDelete={() => setDeleting(still)} />
        {backups.slice(0, shown).map((backup) => {
          const [name, title] = [backup.name, formatMoment(backup.savedAt, today)];
          return (
            <SettingRow
              key={name}
              title={title}
              tag={backup.pinned ? "一直保留" : undefined}
              about={describeBackup(backup)}
              lead={still && <Checkbox label={`选 ${title}`} on={still.has(name)} onChange={(on) => toggle(name, on)} />}
            >
              {!still && <FileActions service={service} backup={backup} busy={busy} onRestore={() => pick(service.id, name)} onDelete={() => setDeleting(new Set([name]))} onChanged={onChanged} />}
            </SettingRow>
          );
        })}
      </SettingGroup>
      {targets.length > 0 && (
        <DeleteDialog
          service={service}
          chosen={targets}
          all={targets.length === backups.length}
          onDeleted={() => {
            setChosen(null);
            onChanged();
          }}
          onClose={() => setDeleting(null)}
        />
      )}
      {dialogs}
    </>
  );
}

/** 备份-38 到 备份-41：那边的全部备份。删过、标过、又备份过或没成功，就重新读。 */
export function FilesPage({ service }: { service: ServiceView }) {
  const [changes, setChanges] = useState(0);
  const found = useBackups(service.id, `${service.lastSuccess} ${service.problem?.text} ${changes}`);
  if (!found) return <EmptyRow>正在读取…</EmptyRow>;
  if ("problem" in found) return <ProblemNote>{found.problem}</ProblemNote>;
  return <Files service={service} backups={found.backups} onChanged={() => setChanges((before) => before + 1)} />;
}
