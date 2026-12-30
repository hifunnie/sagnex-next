import { downloadBackup } from "@/data/backup";
import { useServices } from "@/data/services";
import type { Loaded } from "@/data/workspace";
import { Button, SettingGroup, SettingRow, showProblem, showToast } from "@/ui";
import { BackupServices } from "./services/BackupServices";
import { RestoreButton } from "../shared/RestoreBackup";

const download = () =>
  downloadBackup().then(
    (name) => showToast(`已导出 ${name}`),
    (error: Error) => showProblem(error.message, () => void download()),
  );

/** 设置-3：导出备份、从备份恢复，并说明每天的自动备份在哪里。下面是备份服务（设置-5）。 */
export function BackupTab({ workspace: { cards, streams, tasks } }: Loaded) {
  const services = useServices();
  return (
    <>
      <SettingGroup>
        <SettingRow title="导出备份" about={`${cards.length} 张卡片、${streams.length} 条任务流、${tasks.length} 个任务，连同其他全部内容，存成一个文件`}>
          <Button onClick={() => void download()}>导出</Button>
        </SettingRow>
        <SettingRow title="从备份恢复" about="会替换现在的全部内容。先给你看前后数量，并自动备份一次">
          <RestoreButton>选一份备份</RestoreButton>
        </SettingRow>
        <SettingRow title="每天自动备份" about="程序运行时每天备份一次，留最近 30 份，放在数据文件夹的 backups 里" />
      </SettingGroup>
      {services && <BackupServices {...services} />}
    </>
  );
}
