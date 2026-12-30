import { EventEmitter } from "node:events";
import type { LogView } from "@sagnex/domain";
import { sampleWorkspace } from "@sagnex/domain/testing";
import { beforeEach, expect, it, vi } from "vitest";
import { readAccess } from "../access/index.ts";
import { exportBackup } from "../backup/restore.ts";
import { BackupKeeper } from "../backup/keeper.ts";
import { openServiceStore } from "../backup/service-store.ts";
import { openStorage } from "../storage/database.ts";
import { replaceWorkspace } from "../storage/workspace-store.ts";
import { temporaryFolder, testLogs } from "../testing.ts";
import { createApp } from "./app.ts";

function start() {
  const folder = temporaryFolder();
  const storage = openStorage(folder);
  replaceWorkspace(storage.db, sampleWorkspace());
  const logs = testLogs(folder);
  const keeper = new BackupKeeper({ store: openServiceStore(folder), dataFolder: folder, makeBackup: () => exportBackup(storage), onChange: () => undefined, logs });
  const app = createApp({ storage, keeper, changes: new EventEmitter(), access: readAccess({}), logs, webRoot: "./不存在" });
  const own = { host: "127.0.0.1:4320" };
  const post = (path: string, body: unknown) =>
    app.request(`/api/${path}`, { method: "POST", headers: { ...own, origin: "http://127.0.0.1:4320", "content-type": "application/json" }, body: JSON.stringify(body) });
  const get = async (path: string) => (await app.request(`/api/${path}`, { headers: own })).text();
  const view = async () => JSON.parse(await get("logs")) as LogView;
  return { storage, logs, keeper, post, get, view };
}
beforeEach(() => void vi.spyOn(console, "error").mockReturnValue());

const NOTE = { targetType: "card", targetId: sampleWorkspace().cards[0]!.id, content: "秘密备注" };

it("日志-2：平常不记每次操作；详细时记种类、结果和用时，不记内容和编号", async () => {
  const { get, post, logs } = start();
  await post("commands/add-note", { ...NOTE, id: "n-1" });
  expect(logs.read()).toBe("");
  await post("logs/settings", { detail: true });
  await post("commands/add-note", { ...NOTE, id: "n-2" });
  await post("commands/add-note", { ...NOTE, id: "n-3", targetId: "没有这张" });
  await post("commands/秘密命令", {});
  await post("agent/abc/today", {});
  await get("workspace");
  await post("logs/stuck", { page: "all", ms: 230 });
  const rows = logs.read().trim().split("\n").map((line) => JSON.parse(line) as Record<string, unknown>);
  expect(rows).toMatchObject([
    { kind: "work", type: "command", name: "add-note", status: 200 },
    { kind: "work", type: "command", name: "add-note", status: 409 },
    { kind: "work", type: "agent", name: "today", status: 200 },
    { kind: "work", type: "read", name: null, status: 200 },
    { kind: "stuck", page: "all", ms: 230 },
  ]);
  expect(rows.slice(0, 4).every(({ ms }) => typeof ms === "number")).toBe(true);
  expect(logs.read()).not.toMatch(/秘密|n-\d|abc|没有这张/);
});

it("日志-1、日志-4：保存时出错会记下来，回答和日志里都没有内容", async () => {
  const { storage, post, get, view } = start();
  storage.db.exec("DROP TABLE notes");
  expect((await post("commands/add-note", { ...NOTE, id: "n-1" })).status).toBe(500);
  expect((await view()).problems).toMatchObject([{ place: "request", page: null, times: 1 }]);
  expect(await get("logs/file")).not.toContain("秘密");
});

it("日志-1：页面报来的错记下是哪一页；格式不对的不收", async () => {
  const { post, view } = start();
  const fault = { page: "past", name: "TypeError", message: "“秘密计划”坏了", stack: "TypeError: x\n    at f (http://127.0.0.1:4320/assets/a.js:1:2)" };
  await post("logs/page", fault);
  await post("logs/page", fault);
  expect((await post("logs/page", { ...fault, page: "别的" })).status).toBe(400);
  expect((await view()).problems).toMatchObject([{ place: "page", page: "past", name: "TypeError", text: "“…”坏了", trace: ["at f (/assets/a.js:1:2)"], times: 2 }]);
});

it("日志-1：每次备份只记结果；普通的没成功不算软件的问题", async () => {
  const { keeper, logs, view } = start();
  await keeper.run("local");
  expect(JSON.parse(logs.read().trim())).toMatchObject({ kind: "backup", service: "local", result: "saved" });
  expect((await view()).problems).toEqual([]);
});

it("日志-6：导出的内容和备份里都没有日志", async () => {
  const { post, get } = start();
  await post("logs/settings", { keepDays: 90 });
  await post("logs/page", { page: "all", name: "Error", message: "出错的说明", stack: "" });
  expect(await get("backup")).not.toMatch(/出错的说明|keepDays/);
});
