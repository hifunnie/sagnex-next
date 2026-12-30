import type { EventEmitter } from "node:events";
import { Refusal } from "@sagnex/domain";
import { isAgentTool } from "@sagnex/domain/agent";
import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import { ZodError } from "zod";
import { createAgentTools } from "../agent/index.ts";
import type { BackupKeeper } from "../backup/keeper.ts";
import { createCommands, isCommandName } from "../commands/index.ts";
import type { Storage } from "../storage/database.ts";
import { readSettings } from "../storage/settings-store.ts";
import { readWorkspace } from "../storage/workspace-store.ts";
import { createBackupApi } from "./backup-api.ts";
import { createServiceApi } from "./service-api.ts";

const HEARTBEAT_MS = 30_000;

interface ApiOptions {
  storage: Storage;
  keeper: BackupKeeper;
  changes: EventEmitter;
  build: string;
}

/** 全部接口：读取数据、提交操作、agent 的工具、备份恢复、得知数据有变化。 */
export function createApi({ storage, keeper, changes, build }: ApiOptions): Hono {
  const { db } = storage;
  const api = new Hono();
  const commands = createCommands(db);
  const runTool = createAgentTools(db, commands);
  /** 数据的第几版。从启动的时刻数起，重新启动后也只会更大。页面靠它知道要不要再读 */
  let version = Date.now();
  const changed = () => {
    version += 1;
    changes.emit("change");
  };

  api.get("/health", (c) => c.json({ ok: true }));

  api.get("/workspace", (c) => {
    c.header("cache-control", "no-store");
    return c.json({ version, workspace: readWorkspace(db), settings: readSettings(db) });
  });

  api.post("/commands/:name", async (c) => {
    const name = c.req.param("name");
    if (!isCommandName(name)) return c.json({ error: "没有这种操作。" }, 404);
    const undo = commands.execute(name, await c.req.json());
    changed();
    return c.json({ undo, version });
  });

  // 给 MCP 小程序用的，规则见 docs/05。session 是它这次连接的编号。
  api.post("/agent/:session/:tool", async (c) => {
    const tool = c.req.param("tool");
    if (!isAgentTool(tool)) return c.json({ error: "没有这个工具。" }, 404);
    const { changed: done, result } = runTool(`agent ${c.req.param("session")}`, tool, await c.req.json());
    if (done) changed();
    return c.json(result);
  });

  api.route("/backup/services", createServiceApi(keeper));
  api.route(
    "/backup",
    createBackupApi(storage, () => {
      commands.forget();
      changed();
    }),
  );

  // 其他窗口改了数据时，通知这个窗口重新读取。
  api.get("/changes", (c) =>
    streamSSE(c, async (stream) => {
      const send = () => void stream.writeSSE({ event: "change", data: String(version) });
      changes.on("change", send);
      const sendServices = () => void stream.writeSSE({ event: "services", data: "" });
      changes.on("services", sendServices);
      stream.onAbort(() => void changes.off("change", send).off("services", sendServices));
      while (!stream.aborted) {
        await stream.writeSSE({ event: "heartbeat", data: build });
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
