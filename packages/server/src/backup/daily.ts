import { localDay } from "@sagnex/domain";
import type { Storage } from "../storage/database.ts";
import { exportBackup } from "./restore.ts";

const KEPT = 30;
const CHECK_MS = 10 * 60_000;
export const DAILY = "daily.json";

/** 今天还没备份过就备份一次，再删掉太早的（备份-1、备份-2）。 */
export function backUpDaily(storage: Storage, now = new Date()): void {
  const saved = storage.savedFiles(DAILY);
  if (saved.some(({ savedAt }) => localDay(savedAt) === localDay(now))) return;
  storage.saveFile(DAILY, exportBackup(storage), now);
  for (const { remove } of saved.slice(0, Math.max(0, saved.length + 1 - KEPT))) remove();
}

/** 启动时备份，之后隔一会儿看看是不是到了新的一天。失败时只记下来，不影响使用（备份-3）。 */
export function keepDailyBackups(storage: Storage): () => void {
  const run = () => {
    try {
      backUpDaily(storage);
    } catch (error) {
      console.error("自动备份没有成功：", error);
    }
  };
  run();
  const timer = setInterval(run, CHECK_MS);
  return () => clearInterval(timer);
}
