import { LOCAL_BACKUPS, type StoredBackup } from "@sagnex/domain";
import { useEffect, useState } from "react";
import { listBackups, useServices } from "@/data/services";
import { useToday } from "@/data/use-today";
import { formatMoment } from "@/design";
import { Button, Dialog, EmptyRow, FileButton, Picker, ProblemNote, SettingGroup, SettingRow } from "@/ui";
import { reasonOf } from "./PasswordDialog";

type Found = { from: string; backups: readonly StoredBackup[] } | { from: string; problem: string };

/** 读一个来源里的备份。换了来源以后，之前的结果不再用。 */
function useBackups(from: string): Found | null {
  const [found, setFound] = useState<Found | null>(null);
  useEffect(() => {
    let left = false;
    const show = (result: Found) => {
      if (!left) setFound(result);
    };
    listBackups(from).then(
      (backups) => show({ from, backups }),
      (error: unknown) => show({ from, problem: reasonOf(error) }),
    );
    return () => {
      left = true;
    };
  }, [from]);
  return found?.from === from ? found : null;
}

const aboutOf = ({ own, encrypted }: StoredBackup) => [own ? "这台电脑存的" : "另一台电脑存的", ...(encrypted ? ["已加密"] : [])].join("，");

function Backups({ from, busy, onPick }: { from: string; busy: boolean; onPick: (from: string, name: string) => void }) {
  const today = useToday();
  const found = useBackups(from);
  if (!found) return <EmptyRow>正在读取…</EmptyRow>;
  if ("problem" in found) return <ProblemNote>{found.problem}</ProblemNote>;
  return (
    <SettingGroup>
      {found.backups.map((backup) => (
        <SettingRow key={backup.name} title={formatMoment(backup.savedAt, today)} about={aboutOf(backup)}>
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
