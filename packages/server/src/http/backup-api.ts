import { Hono } from "hono";
import { exportBackup, previewRestore, restoreBackup } from "../backup/restore.ts";
import type { Storage } from "../storage/database.ts";

/** 导出和恢复。整份数据换掉以后调用 onRestored。 */
export function createBackupApi(storage: Storage, onRestored: () => void): Hono {
  const api = new Hono();

  api.get("/", (c) => {
    c.header("cache-control", "no-store");
    c.header("content-disposition", 'attachment; filename="sagnex-backup.json"');
    return c.body(exportBackup(storage), 200, { "content-type": "application/json" });
  });

  // 恢复分两步：先检查文件并看清影响，确认后再替换。
  api.post("/check", async (c) => c.json(previewRestore(storage, await c.req.text())));
  api.post("/restore", async (c) => {
    const savedTo = restoreBackup(storage, await c.req.text(), c.req.query("stamp") ?? "");
    onRestored();
    return c.json({ savedTo });
  });
  return api;
}
