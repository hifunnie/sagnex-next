import { EventEmitter } from "node:events";
import { sampleWorkspace } from "@sagnex/domain/testing";
import { beforeEach, describe, expect, it } from "vitest";
import { readAccess } from "../access/index.ts";
import { BackupKeeper } from "../backup/keeper.ts";
import { openServiceStore } from "../backup/service-store.ts";
import { openStorage } from "../storage/database.ts";
import { replaceWorkspace } from "../storage/workspace-store.ts";
import { temporaryFolder, testLogs } from "../testing.ts";
import { createApp } from "./app.ts";

let app: ReturnType<typeof createApp>;
beforeEach(() => {
  const folder = temporaryFolder();
  const storage = openStorage(folder);
  replaceWorkspace(storage.db, sampleWorkspace());
  const [store, changes] = [openServiceStore(folder), new EventEmitter()];
  const keeper = new BackupKeeper({ store, dataFolder: folder, makeBackup: () => "{}", onChange: () => undefined });
  app = createApp({ storage, keeper, changes, access: readAccess({}), logs: testLogs(folder), webRoot: "./不存在" });
});

const own = { host: "127.0.0.1:4320" };
const write = (headers: Record<string, string>) =>
  app.request("/api/anything", { method: "POST", headers: { ...own, ...headers }, body: "{}" });

describe("服务入口", () => {
  it("健康检查正常，并带有安全响应头", async () => {
    const res = await app.request("/api/health", { headers: own });
    expect(await res.json()).toEqual({ ok: true });
    expect(res.headers.get("content-security-policy")).toContain("default-src 'self'");
  });

  it("拒绝冒用其他域名的读取", async () => {
    const res = await app.request("/api/health", { headers: { host: "evil.example:4320" } });
    expect(res.status).toBe(403);
  });

  it("拒绝其他网页发来的请求", async () => {
    const json = { "content-type": "application/json" };
    expect((await write({ ...json, origin: "https://evil.example" })).status).toBe(403);
    expect((await write({ ...json, origin: "null" })).status).toBe(403);
    expect((await write(json)).status).toBe(403);
  });

  it("写入只接受 JSON", async () => {
    const origin = "http://127.0.0.1:4320";
    expect((await write({ origin, "content-type": "text/plain" })).status).toBe(415);
    expect((await write({ origin, "content-type": "application/json" })).status).toBe(404);
  });
});

describe("读取和操作", () => {
  const post = (name: string, input: unknown) =>
    app.request(`/api/commands/${name}`, {
      method: "POST",
      headers: { ...own, origin: "http://127.0.0.1:4320", "content-type": "application/json" },
      body: JSON.stringify(input),
    });
  /** 每做一次操作，version 都会变大，比较内容时不看它。 */
  const load = async () => {
    const { workspace, settings } = (await (await app.request("/api/workspace", { headers: own })).json()) as Loaded;
    return { workspace, settings };
  };
  interface Loaded {
    workspace: ReturnType<typeof sampleWorkspace>;
    settings: { dueDays: number };
  }
  const note = { id: "n9", targetType: "task", targetId: "t2", content: " 新备注 " };

  it("写备注，重复提交只写一次，撤销后恢复原样", async () => {
    const before = await load();
    const { undo } = (await (await post("add-note", note)).json()) as { undo: string };
    await post("add-note", note);
    const added = (await load()).workspace.notes.filter(({ id }) => id === "n9");
    expect(added).toMatchObject([{ content: "新备注", rev: 1 }]);
    expect((await post("undo", { id: undo })).status).toBe(200);
    expect(await load()).toEqual(before);
  });

  it("不能写的备注会说明原因，数据不变", async () => {
    const before = await load();
    const res = await post("add-note", { ...note, targetId: "无" });
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "要修改的内容已经不在了。" });
    expect((await post("add-note", { ...note, content: "  " })).status).toBe(400);
    expect((await post("delete-note", { id: "n1", rev: 9 })).status).toBe(409);
    expect((await post("toString", {})).status).toBe(404);
    expect(await load()).toEqual(before);
  });

  it("改设置，可以撤销，不接受范围外的天数", async () => {
    expect((await load()).settings.dueDays).toBe(14);
    const { undo } = (await (await post("change-settings", { dueDays: 30 })).json()) as { undo: string };
    expect((await load()).settings.dueDays).toBe(30);
    await post("undo", { id: undo });
    expect((await load()).settings.dueDays).toBe(14);
    expect((await post("change-settings", { dueDays: 1000 })).status).toBe(400);
  });

  it("导出备份，检查后恢复；不对的文件会说明原因", async () => {
    const before = await load();
    const send = (path: string, body: string) =>
      app.request(`/api/backup/${path}`, {
        method: "POST",
        headers: { ...own, origin: "http://127.0.0.1:4320", "content-type": "application/json" },
        body,
      });
    const file = await app.request("/api/backup", { headers: own });
    expect(file.headers.get("content-disposition")).toContain("sagnex-backup");
    const text = await file.text();
    await post("add-note", note);
    const { stamp } = (await (await send("check", text)).json()) as { stamp: string };
    expect((await send("restore", text)).status).toBe(409);
    expect((await send(`restore?stamp=${stamp}`, text)).status).toBe(200);
    expect(await load()).toEqual(before);
    const bad = await send("check", "{}");
    expect(bad.status).toBe(409);
    expect(((await bad.json()) as { error: string }).error).toContain("不是 Sagnex 的备份文件");
  });

  it("有人改了数据，会通知打开的页面", async () => {
    const reader = (await app.request("/api/changes", { headers: own })).body!.getReader() as ReadableStreamDefaultReader<Uint8Array>;
    const read = async () => new TextDecoder().decode((await reader.read()).value);
    expect(await read()).toContain("heartbeat");
    await post("add-note", note);
    let heard = "";
    while (!heard.includes("event: change")) heard += await read();
    expect(heard).toContain("data: ");
    await reader.cancel();
  });
});
