import { chmodSync, existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, expect, it, vi } from "vitest";
import { temporaryFolder } from "../testing.ts";
import { describeFault, traceOf, withoutQuotes } from "./entry.ts";
import { Logs } from "./logs.ts";

const day = (n: number, hour = 9, minute = 0, second = 0) => new Date(2027, 0, n, hour, minute, second);
beforeEach(() => void vi.spyOn(console, "error").mockReturnValue());

function start(dataFolder = temporaryFolder(), version = "1.5.0") {
  const clock = { now: day(1) };
  const logs = new Logs({ dataFolder, version, now: () => clock.now });
  const folder = path.join(dataFolder, "logs");
  const rows = () => logs.read().split("\n").filter(Boolean).map((line) => JSON.parse(line) as Record<string, unknown>);
  return { logs, clock, dataFolder, folder, rows, files: () => readdirSync(folder).toSorted() };
}
const kinds = (rows: Record<string, unknown>[]) => rows.map((row) => row["kind"]);

it("日志-1、日志-3：记下启动、停止、从哪一版换来的，每条都有时间", () => {
  const { logs, dataFolder, rows } = start();
  logs.started();
  logs.stopped();
  const next = start(dataFolder, "1.6.0");
  next.logs.started();
  expect(rows()).toMatchObject([
    { kind: "start", version: "1.5.0", before: null, at: day(1).toISOString() },
    { kind: "stop", at: day(1).toISOString() },
    { kind: "start", version: "1.6.0", before: "1.5.0" },
  ]);
});

it("日志-3：出错时写明在哪里、哪一版、走到了哪一行", () => {
  const { logs, rows } = start();
  logs.fault("request", new TypeError("x is not a function"), "all");
  expect(rows()).toMatchObject([{ kind: "error", place: "request", page: "all", version: "1.5.0", name: "TypeError", text: "x is not a function", times: 1 }]);
  expect((rows()[0]!["trace"] as string[])[0]).toMatch(/^at .*packages\/server\/src\/logs\/logs\.test\.ts:\d+/);
});

it("日志-4：错误说明里引用的文字、网址和电脑上的位置不写进去，程序里的名称留着", () => {
  expect(withoutQuotes(`Unexpected token '秘', "秘密计划" is not valid JSON`)).toBe("Unexpected token “…”, “…” is not valid JSON");
  expect(withoutQuotes("标签“秘密计划”已经有了\n第二行")).toBe("标签“…”已经有了");
  expect(withoutQuotes("没写完的“秘密计划")).toBe("没写完的“…”");
  expect(withoutQuotes("Minified React error #31; visit https://react.dev/errors/31?args[]=秘密计划 for the full message")).toBe("Minified React error #31 … for the full message");
  expect(withoutQuotes("Cannot read properties of undefined (reading 'title')")).toBe("Cannot read properties of undefined (reading 'title')");
  expect(withoutQuotes("ENOENT, open /home/someone/x")).toBe("ENOENT, open ~/x");
  const stack = ["Error: 秘密计划", "秘密计划第二行", "    at f (file:///home/someone/app/packages/web/a.ts:1:2)", "    at http://127.0.0.1:4320/assets/a.js?x=秘密计划:3:4"].join("\n");
  expect(traceOf(stack)).toEqual(["at f (packages/web/a.ts:1:2)", "at /assets/a.js:3:4"]);
});

it("日志-4：备份和登录出的错，只留种类和位置", () => {
  const error = new Error("https://a.example 口令 不对", { cause: new Error("口令") });
  for (const place of ["backup", "login"] as const) expect(describeFault(place, error)).toMatchObject({ name: "Error", text: "" });
  expect(describeFault("start", new Error("升级失败", { cause: new Error("disk full") })).text).toBe("升级失败 ← disk full");
  expect(describeFault("page", "秘密计划")).toEqual({ name: "string", text: "", trace: [] });
});

it("日志-5：同一个错一分钟最多写一条，次数不丢；不同的错分开记", () => {
  const { logs, clock, folder, files } = start();
  const error = new Error("坏了");
  const written = () => readFileSync(path.join(folder, files()[0]!), "utf8").split("\n").filter(Boolean).length;
  for (let n = 0; n < 1000; n += 1) logs.fault("page", error);
  expect(written()).toBe(1);
  logs.fault("page", new Error("另一个"));
  expect(written()).toBe(2);
  clock.now = day(1, 9, 1, 1);
  logs.fault("page", error);
  expect(written()).toBe(3);
  expect(logs.view().problems.map(({ text, times }) => [text, times])).toEqual([["坏了", 1001], ["另一个", 1]]);
});

it("日志-6：只有自己能读写，和数据库、备份分开放", () => {
  const { logs, dataFolder, folder, files } = start();
  logs.started();
  expect(files()).toEqual(["2027-01-01-001.jsonl"]);
  expect(statSync(folder).mode & 0o777).toBe(0o700);
  for (const file of [path.join(folder, files()[0]!), path.join(dataFolder, "log-settings.json")]) expect(statSync(file).mode & 0o777).toBe(0o600);
});

it("日志-7：默认留 30 天，改短以后马上清理，不碰别的文件", () => {
  const { logs, clock, folder, files } = start();
  expect(logs.view().keepDays).toBe(30);
  for (const n of [1, 2, 25, 31]) {
    clock.now = day(n);
    logs.started();
  }
  expect(files()).toEqual(["2027-01-02-001.jsonl", "2027-01-25-001.jsonl", "2027-01-31-001.jsonl"]);
  writeFileSync(path.join(folder, "我自己放的.txt"), "");
  logs.change({ keepDays: 7 });
  expect(files()).toEqual(["2027-01-25-001.jsonl", "2027-01-31-001.jsonl", "我自己放的.txt"]);
  expect(logs.view().keepDays).toBe(7);
});

it("日志-8：最多占 20 MB，先删最旧的；写满 1 MB 换一个文件", () => {
  const { logs, clock, folder, files } = start();
  logs.started();
  const name = (part: number) => `2027-01-01-${String(part).padStart(3, "0")}.jsonl`;
  for (let part = 1; part <= 25; part += 1) writeFileSync(path.join(folder, name(part)), `${"x".repeat(999_999)}\n`);
  clock.now = day(2);
  logs.fault("page", new Error("第二天"));
  expect(logs.view().bytes).toBeLessThanOrEqual(19_000_000);
  expect(files()).toEqual([...Array.from({ length: 18 }, (_, n) => name(n + 8)), "2027-01-02-001.jsonl"]);
  const stack = `at ${"f".repeat(190)}\n`.repeat(10);
  for (let n = 0; n < 500; n += 1) logs.fault("page", Object.assign(new Error(`第 ${n} 个`), { stack }));
  expect(files().at(-1)).toBe("2027-01-02-002.jsonl");
  expect(files()).not.toContain(name(8));
  expect(logs.view().bytes).toBeLessThanOrEqual(20_000_000);
});

it("日志-11：最多列 50 种", () => {
  const { logs } = start();
  for (let n = 0; n < 60; n += 1) logs.fault("page", new Error(`第 ${n} 个`));
  expect(logs.view().problems).toHaveLength(50);
});

it("日志-9：“详细”24 小时后自动变回平常，重新启动也算", () => {
  const { logs, dataFolder } = start();
  expect(logs.detailed).toBe(false);
  logs.change({ detail: true });
  expect(logs.view().detailUntil).toBe(day(2).toISOString());
  const again = start(dataFolder);
  again.clock.now = day(2, 8, 59);
  expect(again.logs.detailed).toBe(true);
  again.clock.now = day(2, 9);
  expect(again.logs.detailed).toBe(false);
  expect(again.logs.view().detailUntil).toBeNull();
  logs.change({ detail: false });
  expect(logs.detailed).toBe(false);
});

it("日志-10：写不进去、设置坏了、文件夹没了，都照常用", () => {
  const { logs, dataFolder, folder } = start();
  writeFileSync(path.join(dataFolder, "log-settings.json"), "坏了");
  expect(start(dataFolder).logs.view()).toMatchObject({ keepDays: 30, problems: [] });
  logs.started();
  chmodSync(folder, 0o500);
  chmodSync(path.join(folder, "2027-01-01-001.jsonl"), 0o400);
  expect(() => logs.fault("page", new Error("写不进去"))).not.toThrow();
  chmodSync(folder, 0o700);
  rmSync(folder, { recursive: true });
  logs.fault("page", new Error("文件夹没了"));
  expect(logs.view().problems.map(({ text }) => text)).toEqual(["文件夹没了"]);
  rmSync(dataFolder, { recursive: true });
  expect(() => logs.stopped()).not.toThrow();
  expect(existsSync(dataFolder)).toBe(false);
});

it("日志-10：平常的记录先攒着，过一会儿一起写", () => {
  vi.useFakeTimers();
  const { logs, folder } = start();
  logs.add({ kind: "restored" });
  expect(existsSync(folder)).toBe(false);
  vi.advanceTimersByTime(250);
  expect(existsSync(folder)).toBe(true);
  vi.useRealTimers();
});

it("日志-11：同一个错合成一条，最近出过的在前；写坏的行跳过", () => {
  const { logs, clock, folder, files } = start();
  const [first, second] = [new Error("甲"), new Error("乙")];
  logs.fault("page", first, "focus");
  logs.fault("request", second);
  clock.now = day(3);
  logs.fault("page", first, "past");
  writeFileSync(path.join(folder, files()[0]!), '{"kind":"error","at":"写到一半', { flag: "a" });
  expect(logs.view().problems).toMatchObject([
    { text: "甲", times: 2, page: "past", first: day(1).toISOString(), last: day(3).toISOString() },
    { text: "乙", times: 1, page: null },
  ]);
  // 写到一半断电，再启动以后接着写的不受影响。
  writeFileSync(path.join(folder, files()[1]!), '{"kind":"error","at":"写到一半', { flag: "a" });
  const again = start(path.dirname(folder));
  again.clock.now = day(3);
  again.logs.fault("page", first);
  expect(again.logs.view().problems[0]).toMatchObject({ text: "甲", times: 3 });
});

it("日志-13：清空以后什么都不剩，设置不变，还能接着记", () => {
  const { logs, rows } = start();
  logs.change({ keepDays: 90, detail: true });
  logs.fault("page", new Error("坏了"));
  logs.clear();
  expect(logs.view()).toMatchObject({ keepDays: 90, detailUntil: day(2).toISOString(), bytes: 0, problems: [] });
  logs.stopped();
  expect(kinds(rows())).toEqual(["stop"]);
});
