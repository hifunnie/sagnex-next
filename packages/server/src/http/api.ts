import { EventEmitter } from "node:events";
import { Refusal } from "@sagnex/domain";
import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import { ZodError } from "zod";
import { exportBackup, previewRestore, restoreBackup } from "../backup/restore.ts";
import { createCommands, isCommandName } from "../commands/index.ts";
import type { Storage } from "../storage/database.ts";
import { readSettings } from "../storage/settings-store.ts";
import { readWorkspace } from "../storage/workspace-store.ts";

const HEARTBEAT_MS = 30_000;

/** 界面用到的全部接口：读取数据、提交操作、备份恢复、得知数据有变化。 */
export function createApi(storage: Storage): Hono {
  const { db } = storage;
  const api = new Hono();
  const commands = createCommands(db);
  const changes = new EventEmitter().setMaxListeners(0);

  api.get("/health", (c) => c.json({ ok: true }));

  api.get("/workspace", (c) => {
    c.header("cache-control", "no-store");
    return c.json({ workspace: readWorkspace(db), settings: readSettings(db) });
  });

  api.post("/commands/:name", async (c) => {
    const name = c.req.param("name");
    if (!isCommandName(name)) return c.json({ error: "没有这种操作。" }, 404);
    const undo = commands.execute(name, await c.req.json());
    changes.emit("change");
    return c.json({ undo });
  });

  api.get("/backup", (c) => {
    c.header("cache-control", "no-store");
    c.header("content-disposition", 'attachment; filename="sagnex-backup.json"');
    return c.body(exportBackup(storage), 200, { "content-type": "application/json" });
  });

  // 恢复分两步：先检查文件并看清影响，确认后再替换。
  api.post("/backup/check", async (c) => c.json(previewRestore(storage, await c.req.text())));
  api.post("/backup/restore", async (c) => {
    const savedTo = restoreBackup(storage, await c.req.text(), c.req.query("stamp") ?? "");
    commands.forget();
    changes.emit("change");
    return c.json({ savedTo });
  });

  // 其他窗口改了数据时，通知这个窗口重新读取。
  api.get("/changes", (c) =>
    streamSSE(c, async (stream) => {
      const send = () => void stream.writeSSE({ event: "change", data: "" });
      changes.on("change", send);
      stream.onAbort(() => void changes.off("change", send));
      while (!stream.aborted) {
        await stream.writeSSE({ event: "heartbeat", data: "" });
        await stream.sleep(HEARTBEAT_MS);
      }
    }),
  );

  api.onError((error, c) => {
    if (error instanceof Refusal) return c.json({ error: error.message }, 409);
    if (error instanceof ZodError || error instanceof SyntaxError) return c.json({ error: "提交的内容格式不对。" }, 400);
    console.error(error);
    return c.json({ error: "保存时出错了，数据没有改动。" }, 500);
  });
  return api;
}
