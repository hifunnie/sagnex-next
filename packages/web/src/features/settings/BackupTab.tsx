import { downloadBackup } from "@/data/backup";
import { useServices } from "@/data/services";
import { Button, SettingGroup, SettingRow, showProblem, showToast } from "@/ui";
import { BackupServices } from "./services/BackupServices";
import { RestoreFileButton } from "../shared/RestoreBackup";

const download = () =>
  downloadBackup().then(
    (name) => showToast(`已导出 ${name}`),
    (error: Error) => showProblem(error.message, () => void download()),
  );

/** 设置-3：上面是自己保管的文件，一出一进；下面是 Sagnex 管的自动备份（设置-5）。 */
export function BackupTab() {
  const services = useServices();
  return (
    <>
      <SettingGroup title="自己保管的文件">
        <SettingRow title="导出到文件" about="把现在的全部内容存成一个文件，不加密，由你自己保管">
          <Button onClick={() => void download()}>导出</Button>
        </SettingRow>
        <SettingRow title="从文件恢复" about="用一个备份文件换掉现在的全部内容，换之前先给你看前后数量">
          <RestoreFileButton />
        </SettingRow>
      </SettingGroup>
      {services && <BackupServices {...services} />}
    </>
  );
}
