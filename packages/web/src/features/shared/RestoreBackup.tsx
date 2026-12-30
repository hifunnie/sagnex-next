import type { Counts } from "@sagnex/domain";
import { useState } from "react";
import { type CheckedBackup, checkBackup, restoreBackup } from "@/data/backup";
import { useToday } from "@/data/use-today";
import { formatMoment } from "@/design";
import { Compare, FileButton, showProblem, showToast } from "@/ui";
import { FormDialog } from "./FormDialog";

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

const reasonOf = (error: unknown) => (error instanceof Error ? error.message : "出错了，请再试一次。");

/** 补-4：并排写出现在和备份里各有多少，点“恢复”才替换。 */
function RestoreDialog({ backup, onClose }: { backup: CheckedBackup; onClose: () => void }) {
  const today = useToday();
  const { now, file, exportedAt } = backup.preview;
  const rows = (Object.keys(NAMES) as (keyof Counts)[]).map((key) => ({ name: NAMES[key], values: [now[key], file[key]] as const }));
  const submit = async () => {
    try {
      await restoreBackup(backup);
      onClose();
      showToast("已从备份恢复，原来的内容已自动备份");
      return true;
    } catch (error) {
      showProblem(reasonOf(error));
      return false;
    }
  };
  return (
    <FormDialog title="从备份恢复" action="恢复" kind="danger-fill" onSubmit={submit} onClose={onClose}>
      <p>这份备份是 {formatMoment(exportedAt, today)} 导出的。恢复后，现在的全部内容和偏好都换成备份里的。</p>
      <Compare heads={["现在", "备份里"]} rows={rows} />
      <p>恢复之前，会先把现在的内容自动备份到程序的 data/backups 文件夹。恢复不能用 Ctrl + Z 撤销，想换回来，就用那份备份再恢复一次。</p>
    </FormDialog>
  );
}

/** 选一个备份文件，检查没问题后给出确认页。设置和空的聚焦页都用它。 */
export function RestoreButton({ children }: { children: string }) {
  const [backup, setBackup] = useState<CheckedBackup | null>(null);
  const pick = (file: File) => void checkBackup(file).then(setBackup, (error: unknown) => showProblem(reasonOf(error)));
  return (
    <>
      <FileButton accept=".json,application/json" onPick={pick}>
        {children}
      </FileButton>
      {backup && <RestoreDialog backup={backup} onClose={() => setBackup(null)} />}
    </>
  );
}
