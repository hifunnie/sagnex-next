import { countsOf, Refusal, type RestorePreview } from "@sagnex/domain";
import type { Storage } from "../storage/database.ts";
import { readSettings } from "../storage/settings-store.ts";
import { readWorkspace } from "../storage/workspace-store.ts";
import { makeBackup, readBackup } from "./backup-file.ts";
import { checksumOf } from "./checksum.ts";
import { importWorkspace } from "./import-workspace.ts";

export function exportBackup({ db }: Storage): string {
  return makeBackup(readWorkspace(db), readSettings(db), new Date().toISOString());
}

const stampOf = ({ db }: Storage) => checksumOf({ workspace: readWorkspace(db), settings: readSettings(db) });

/** 只检查文件，说明恢复前后各有多少内容，不改数据。 */
export function previewRestore(storage: Storage, text: string): RestorePreview {
  const { exportedAt, workspace } = readBackup(text);
  return { exportedAt, now: countsOf(readWorkspace(storage.db)), file: countsOf(workspace), stamp: stampOf(storage) };
}

/** 用文件替换现有数据。会再检查一次文件，并先把现有数据存成备份，返回备份的位置。 */
export function restoreBackup(storage: Storage, text: string, stamp: string): string | null {
  const { workspace, settings } = readBackup(text);
  if (stampOf(storage) !== stamp) throw new Refusal("检查之后数据又有改动，请重新选择文件检查一次。");
  // 存成同样的备份文件，这样想反悔时，用同一个界面就能换回来。
  const backUp = (reason: string) => storage.saveFile(`${reason}.json`, exportBackup(storage));
  return importWorkspace({ db: storage.db, backUp }, workspace, settings);
}
