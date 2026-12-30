import { DEFAULT_BACKUP_RULES } from "@sagnex/domain";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";
import { temporaryFolder } from "../testing.ts";
import { day, PASSWORD, start } from "./keeper-fakes.ts";
import { ServiceProblem } from "./services/service.ts";

/** 加好一个服务，内容每次都变，数一数到某个时刻会不会自动送。 */
async function ready() {
  const all = start();
  const id = await all.add();
  await all.setRules(id, { skipSame: false });
  const sentAt = async (now: Date) => {
    const before = all.state.puts;
    all.keeper.runDue(now);
    await all.settled();
    return all.state.puts > before;
  };
  return { ...all, id, sentAt };
}

it("备份-12：每小时、每 6 小时、每周，或只手动", async () => {
  const { id, keeper, setRules, sentAt, view } = await ready();
  await keeper.run(id, day(5, 9));
  await setRules(id, { every: "hour" });
  expect(await sentAt(day(5, 9, 59))).toBe(false);
  expect(await sentAt(day(5, 10))).toBe(true);
  await setRules(id, { every: "six-hours" });
  expect(await sentAt(day(5, 15, 59))).toBe(false);
  expect(await sentAt(day(5, 16))).toBe(true);
  await setRules(id, { every: "week" });
  expect(view(id).nextAt).toBe(day(12, 0).toISOString());
  expect(await sentAt(day(11, 23))).toBe(false);
  expect(await sentAt(day(12, 0))).toBe(true);
  await setRules(id, { every: "manual" });
  expect(view(id).nextAt).toBeNull();
  expect(await sentAt(day(60))).toBe(false);
});

it("备份-12：电脑的时间往回调过，也不会一直等下去", async () => {
  const { id, keeper, sentAt } = await ready();
  await keeper.run(id, day(50));
  expect(await sentAt(day(5))).toBe(true);
});

it("备份-15：只手动的没成功时不自动重试，也不写什么时候再试", async () => {
  const { id, keeper, setRules, sentAt, state, view } = await ready();
  await setRules(id, { every: "manual" });
  state.problem = new ServiceProblem("unreachable", "断网了");
  await keeper.run(id, day(5));
  expect(view(id)).toMatchObject({ problem: { text: "断网了" }, retryAt: null });
  expect(await sentAt(day(6))).toBe(false);
});

it("备份-16、备份-35：自动备份时内容没变就跳过；变了、那一份不在了，或手动备份时照样存", async () => {
  const { id, files, keeper, setRules, state, view } = await ready();
  await setRules(id, { skipSame: true });
  const autoSaves = async (n: number) => {
    const before = state.puts;
    await keeper.run(id, day(n), true);
    return state.puts > before;
  };
  expect(await autoSaves(5)).toBe(false);
  expect(view(id)).toMatchObject({ skipped: true, lastSuccess: day(5).toISOString() });
  state.content = state.content.replace(/"exportedAt":"[^"]+"/, `"exportedAt":"${day(6).toISOString()}"`);
  expect(await autoSaves(6)).toBe(false);
  await keeper.run(id, day(7));
  expect(files.size).toBe(2);
  expect(view(id).skipped).toBe(false);
  files.clear();
  expect(await autoSaves(8)).toBe(true);
  state.content = state.content.replace('"notes":[', '"notes":[{},');
  expect(await autoSaves(9)).toBe(true);
  expect(await autoSaves(10)).toBe(false);
});

it("备份-35：改了加密或备份密码，算内容变了", async () => {
  const { id, files, keeper, view } = await ready();
  await expect(keeper.setRules(id, { encrypted: true, rules: DEFAULT_BACKUP_RULES, password: null })).rejects.toThrow("备份密码");
  await keeper.setRules(id, { encrypted: true, rules: DEFAULT_BACKUP_RULES, password: PASSWORD });
  await keeper.run(id, day(5), true);
  expect(view(id)).toMatchObject({ encrypted: true, skipped: false });
  expect([...files.keys()].filter((name) => name.endsWith(".enc"))).toHaveLength(1);
  await keeper.setPassword("换了一个新的密码");
  await keeper.run(id, day(6), true);
  expect(view(id).skipped).toBe(false);
});

it("备份-34：每个服务各设各的；1.1.0 存的设置能直接读，用默认的规则", async () => {
  const { add, keeper, setRules, view } = start();
  const [first, second] = [await add(), await add({ name: "第二个" })];
  await setRules(first, { every: "week", keepDays: 90 });
  expect(view(first).rules).toMatchObject({ every: "week", keepDays: 90 });
  expect(view(second).rules).toEqual(DEFAULT_BACKUP_RULES);
  expect(keeper.view().services).toHaveLength(2);

  const folder = temporaryFolder();
  const old = { id: "a", kind: "cloud", name: "网盘", enabled: true, encrypted: false, values: { url: "https://a.example", token: "x" }, lastSuccess: null, problem: null, failedDays: [] };
  writeFileSync(path.join(folder, "backup-services.json"), JSON.stringify({ version: 1, device: "abc123", key: null, services: [old] }));
  expect(start(folder).keeper.view()).toMatchObject({ lost: false, services: [{ name: "网盘", rules: DEFAULT_BACKUP_RULES, stock: null, place: "https://a.example" }] });
});

it("备份-37：改规则不马上删；先算出会多删几份，下次备份成功后才清理", async () => {
  const { id, files, keeper, setRules, view } = await ready();
  files.clear();
  for (let n = 1; n <= 20; n += 1) await keeper.run(id, day(n));
  // 都是很久以后的日子，用今天的日期算时，只有份数和空间会起作用。
  const { rules } = view(id);
  expect(await keeper.shelf.wouldRemove(id, rules)).toBe(0);
  await setRules(id, { keepDays: 7 });
  expect(files.size).toBe(20);
  await keeper.run(id, day(21));
  expect(files.size).toBe(7);
  expect(view(id).stock?.count).toBe(7);
});

it("设置-7：几天没成功才提醒，每个服务自己设，也可以不提醒", async () => {
  const { id, keeper, setRules, state } = await ready();
  state.problem = new ServiceProblem("unreachable", "断网了");
  await keeper.run(id, day(5));
  expect(keeper.view().attention).toBe(false);
  await setRules(id, { remindDays: 1 });
  expect(keeper.view().attention).toBe(true);
  await setRules(id, { remindDays: 7 });
  for (const n of [6, 7, 8, 9, 10]) await keeper.run(id, day(n));
  expect(keeper.view().attention).toBe(false);
  await keeper.run(id, day(11));
  expect(keeper.view().attention).toBe(true);
  await setRules(id, { remindDays: null });
  expect(keeper.view().attention).toBe(false);
});
