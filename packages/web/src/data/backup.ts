import { localDay, type RestorePreview } from "@sagnex/domain";
import { CommandError, post, refresh } from "./workspace";

/** 导出全部内容，由浏览器存成一个文件。返回文件名。 */
export async function downloadBackup(): Promise<string> {
  const res = await fetch("/api/backup").catch(() => null);
  if (!res?.ok) throw new CommandError("没有导出成功，请确认程序还开着。", true);
  const link = document.createElement("a");
  link.href = URL.createObjectURL(await res.blob());
  link.download = `sagnex-备份-${localDay(new Date())}.json`;
  link.click();
  URL.revokeObjectURL(link.href);
  return link.download;
}

/** 选好、检查过、还没恢复的备份。 */
export interface CheckedBackup {
  text: string;
  preview: RestorePreview;
}

/** 只检查文件，数据不变。 */
export async function checkBackup(file: File): Promise<CheckedBackup> {
  const text = await file.text();
  return { text, preview: await post<RestorePreview>("backup/check", text) };
}

/** 用备份替换现在的全部内容。检查之后又改过时会被拒绝。 */
export async function restoreBackup({ text, preview }: CheckedBackup): Promise<void> {
  await post(`backup/restore?stamp=${encodeURIComponent(preview.stamp)}`, text);
  await refresh();
}
