import { LOCAL_BACKUPS } from "@sagnex/domain";
import { useState } from "react";
import { useServices } from "@/data/services";
import { useToday } from "@/data/use-today";
import { formatMoment } from "@/design";
import { Button, Dialog, EmptyRow, FileButton, Picker, ProblemNote, SettingGroup, SettingRow } from "@/ui";
import { describeBackup, useBackups } from "./stored-backups";

function Backups({ from, busy, onPick }: { from: string; busy: boolean; onPick: (from: string, name: string) => void }) {
  const today = useToday();
  const found = useBackups(from);
  if (!found) return <EmptyRow>正在读取…</EmptyRow>;
  if ("problem" in found) return <ProblemNote>{found.problem}</ProblemNote>;
  return (
    <SettingGroup>
      {found.backups.map((backup) => (
        <SettingRow key={backup.name} title={formatMoment(backup.savedAt, today)} about={describeBackup(backup)}>
          <Button disabled={busy} onClick={() => onPick(from, backup.name)}>
            选这份
          </Button>
        </SettingRow>
      ))}
      {found.backups.length === 0 && <EmptyRow>这里还没有备份。</EmptyRow>}
    </SettingGroup>
  );
}

export interface BackupPickerProps {
  busy: boolean;
  onFile: (file: File) => void;
  onPick: (from: string, name: string) => void;
  onClose: () => void;
}

/** 设置-6、备份-30：选本机的自动备份、一个启用的服务，或自己选一个文件。 */
export function BackupPicker({ busy, onFile, onPick, onClose }: BackupPickerProps) {
  const [from, setFrom] = useState(LOCAL_BACKUPS);
  const services = useServices()?.services.filter(({ enabled }) => enabled) ?? [];
  const sources = [{ value: LOCAL_BACKUPS, text: "本机的自动备份" }, ...services.map(({ id, name }) => ({ value: id, text: name }))];
  return (
    <Dialog
      title="选一份备份"
      onClose={onClose}
      footer={
        <FileButton accept=".json,.enc,application/json" disabled={busy} onPick={onFile}>
          从文件选择
        </FileButton>
      }
    >
      {sources.length > 1 && <Picker label="从哪里恢复" value={from} options={sources} onChange={setFrom} />}
      <Backups key={from} from={from} busy={busy} onPick={onPick} />
    </Dialog>
  );
}
