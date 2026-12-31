import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { DEFAULT_BACKUP_RULES, LOCAL_BACKUPS as LOCAL } from "@sagnex/domain";
import { sampleWorkspace } from "@sagnex/domain/testing";
import { expect, it, vi } from "vitest";
import { stampOf } from "../storage/stamp.ts";
import { readBackup } from "./backup-file.ts";
import { day, start } from "./keeper-fakes.ts";

const RULES = { ...DEFAULT_BACKUP_RULES, skipSame: false };

/** 只有“这台电脑”，内容没变也存，才看得出存没存。 */
async function ready() {
  const all = start();
  const folder = path.join(all.folder, "backups");
  mkdirSync(folder);
  await all.keeper.setRules(LOCAL, { encrypted: false, rules: RULES, password: null });
  const files = () => readdirSync(folder).toSorted();
  const drop = (n: number, what: string) => writeFileSync(path.join(folder, `${stampOf(day(n))}-${what}`), "{}");
  const due = async (at: Date) => {
    all.keeper.runDue(at);
    await all.settled();
  };
  return { ...all, folder, files, drop, due };
}

it("备份-1：默认每天自动备份一次，到了新的一天再备份；也能立即备份", async () => {
  const { due, files, keeper } = await ready();
  await due(day(1));
  await due(day(1, 23));
  expect(files()).toEqual([`${stampOf(day(1))}-daily.json`]);
  await due(day(2, 0));
  expect(files()).toHaveLength(2);
  await keeper.run(LOCAL, day(2, 5));
  expect(files()).toHaveLength(3);
});

it("备份-2、备份-44：按规则清理旧的；恢复前、更新前存的都列出来，写明原因，不清理；不认识的不动", async () => {
  const { drop, files, folder, keeper } = await ready();
  drop(-3, "before-import.json");
  drop(-2, "before-1.2.0.json");
  writeFileSync(path.join(folder, "说明.txt"), "别的");
  for (let n = 1; n <= 40; n += 1) await keeper.run(LOCAL, day(n));
  expect(files().filter((name) => name.endsWith("daily.json"))).toHaveLength(30);
  const backups = await keeper.shelf.list(LOCAL);
  expect(backups.slice(-2)).toMatchObject([{ reason: "update", own: true }, { reason: "restore", savedAt: day(-3).toISOString() }]);
  expect(backups).toHaveLength(32);
  expect(files()).toContain("说明.txt");
  await keeper.shelf.remove(LOCAL, [backups.at(-1)!.name]);
  expect(files().some((name) => name.endsWith("before-import.json"))).toBe(false);
});

it("备份-44：同一秒里存的几份，也按存的先后排", async () => {
  const { drop, keeper } = await ready();
  for (const what of ["before-import.json", "before-1.2.0.json", "daily.json"]) drop(1, what);
  expect((await keeper.shelf.list(LOCAL)).map(({ reason }) => reason)).toEqual(["restore", null, "update"]);
});

it("备份-3：和手动导出的是同一种文件，能用来恢复；没成功时程序照常运行，并写明原因", async () => {
  const { files, folder, keeper, state, view } = await ready();
  await keeper.run(LOCAL, day(1));
  expect(readBackup(readFileSync(path.join(folder, files()[0]!), "utf8")).workspace).toEqual(sampleWorkspace());
  const [backup] = await keeper.shelf.list(LOCAL);
  expect(await keeper.shelf.fetch(LOCAL, backup!.name, null)).toEqual({ text: state.content });
  const log = vi.spyOn(console, "error").mockReturnValue();
  state.content = "坏了";
  await keeper.run(LOCAL, day(2));
  expect(log).toHaveBeenCalledOnce();
  expect(view(LOCAL).problem).toMatchObject({ reason: "other" });
});

it("备份-42、备份-43：总在最前面，不能停用、移除、改连接，不能只手动，也不加密", async () => {
  const { add, keeper, view } = await ready();
  await add();
  expect(keeper.view().services.map(({ name }) => name)).toEqual(["这台电脑", "网盘"]);
  expect(keeper.view().kinds.some(({ id }) => id === LOCAL)).toBe(false);
  expect(() => keeper.turn(LOCAL, false)).toThrow("不能停用");
  expect(() => keeper.remove(LOCAL)).toThrow("移除");
  await expect(keeper.edit(LOCAL, { name: "x", values: {} })).rejects.toThrow("不能");
  await expect(keeper.setRules(LOCAL, { encrypted: false, rules: { ...RULES, every: "manual" }, password: null })).rejects.toThrow("只手动");
  await expect(keeper.setRules(LOCAL, { encrypted: true, rules: RULES, password: "一个备份密码 1" })).rejects.toThrow("不加密");
  await keeper.setRules(LOCAL, { encrypted: false, rules: { ...RULES, every: "hour" }, password: null });
  expect(view(LOCAL)).toMatchObject({ enabled: true, encrypted: false, rules: { every: "hour" }, place: expect.stringMatching(/backups$/) as string });
});

it("备份-42：规则存得住，重新启动后还在；别的服务设置不受影响", async () => {
  const { add, folder, keeper } = await ready();
  await add();
  await keeper.setRules(LOCAL, { encrypted: false, rules: { ...RULES, keepDays: 90 }, password: null });
  const again = start(path.dirname(folder)).keeper.view().services;
  expect(again.map(({ rules }) => rules.keepDays)).toEqual([90, 30]);
});
