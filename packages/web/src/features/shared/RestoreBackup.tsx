import type { Counts, OpenedBackup } from "@sagnex/domain";
import { useState } from "react";
import { type CheckedBackup, checkBackup, restoreBackup } from "@/data/backup";
import { fetchBackup, openBackup } from "@/data/services";
import { useToday } from "@/data/use-today";
import { formatMoment } from "@/design";
import { Button, Compare, FileButton, showProblem, showToast } from "@/ui";
import { BackupPicker } from "./BackupPicker";
import { FormDialog } from "./FormDialog";
import { reasonOf, UnlockDialog } from "./PasswordDialog";

const NAMES: Record<keyof Counts, string> = {
  cards: "卡片",
  streams: "任务流",
  tasks: "任务",
  statusEvents: "状态记录",
  hardLinks: "任务的先后",
  softLinks: "关联",
  notes: "备注",
  tags: "标签",
  cardTags: "卡片上贴的标签",
  savedFilters: "保存的筛选",
};

/** 补-4：并排写出现在和备份里各有多少，点“恢复”才替换。 */
function RestoreDialog({ backup, onClose, onDone }: { backup: CheckedBackup; onClose: () => void; onDone: () => void }) {
  const today = useToday();
  const { now, file, exportedAt } = backup.preview;
  const rows = (Object.keys(NAMES) as (keyof Counts)[]).map((key) => ({ name: NAMES[key], values: [now[key], file[key]] as const }));
  const submit = async () => {
    try {
      await restoreBackup(backup);
      onDone();
      showToast("已从备份恢复，原来的内容已自动备份");
      return true;
    } catch (error) {
      showProblem(reasonOf(error));
      return false;
    }
  };
  return (
    <FormDialog title="从备份恢复" action="恢复" kind="danger-fill" onSubmit={submit} onClose={onClose}>
      <p>这份备份是 {formatMoment(exportedAt, today)} 存的。恢复后，现在的全部内容和偏好都换成备份里的，备份服务的设置不变。</p>
      <Compare heads={["现在", "备份里"]} rows={rows} />
      <p>恢复之前，会先把现在的内容自动存一份。恢复不能用 Ctrl + Z 撤销，想换回来，就到“设置 → 备份 → 这台电脑 → 管理”里，恢复写着“恢复前自动存的”那份。</p>
    </FormDialog>
  );
}

/** 打开一份备份。没有密码时传 null。 */
type Open = (password: string | null) => Promise<OpenedBackup>;

/** 从打开一份备份到换掉现在的内容：需要时问密码，检查没问题后给出确认页。dialogs 要放到页面上。 */
export function useRestore(onDone: () => void) {
  const [busy, setBusy] = useState(false);
  const [locked, setLocked] = useState<Open | null>(null);
  const [backup, setBackup] = useState<CheckedBackup | null>(null);

  const read = async (open: Open, password: string | null) => {
    const opened = await open(password);
    if ("locked" in opened) return setLocked(() => open);
    setBackup(await checkBackup(opened.text));
    setLocked(null);
  };
  const start = (open: Open) => {
    setBusy(true);
    void read(open, null)
      .catch((error: unknown) => showProblem(reasonOf(error)))
      .finally(() => setBusy(false));
  };
  const finish = () => {
    setBackup(null);
    onDone();
  };
  const dialogs = (
    <>
      {locked && <UnlockDialog onOpen={(password) => read(locked, password)} onClose={() => setLocked(null)} />}
      {backup && <RestoreDialog backup={backup} onClose={() => setBackup(null)} onDone={finish} />}
    </>
  );
  /** 从一个来源里取一份来恢复 */
  const pick = (from: string, name: string) => start((password) => fetchBackup(from, name, password));
  /** 用自己手里的一个文件来恢复 */
  const pickFile = (file: File) => start(async (password) => openBackup(await file.text(), password));
  return { busy, pick, pickFile, dialogs };
}

/** 能选的备份文件：没加密的和加密的 */
export const BACKUP_FILES = ".json,.enc,application/json";

/** 设置-3：用自己手里的一个文件来恢复。 */
export function RestoreFileButton() {
  const { busy, pickFile, dialogs } = useRestore(() => undefined);
  return (
    <>
      <FileButton accept={BACKUP_FILES} disabled={busy} onPick={pickFile}>
        选择文件
      </FileButton>
      {dialogs}
    </>
  );
}

/** 设置-6：一张卡片都没有时，从任何一处选一份备份来恢复。 */
export function RestoreButton({ children }: { children: string }) {
  const [picking, setPicking] = useState(false);
  const { busy, pick, pickFile, dialogs } = useRestore(() => setPicking(false));
  return (
    <>
      <Button onClick={() => setPicking(true)}>{children}</Button>
      {picking && (
        <BackupPicker busy={busy} onFile={pickFile} onPick={pick} onClose={() => setPicking(false)} />
      )}
      {dialogs}
    </>
  );
}
