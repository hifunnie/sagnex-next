import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { DEFAULT_BACKUP_RULES } from "@sagnex/domain";
import { sampleWorkspace } from "@sagnex/domain/testing";
import { expect, it, vi } from "vitest";
import { readBackup } from "./backup-file.ts";
import { step } from "./deliver.ts";
import { BACKUP, day, PASSWORD, start } from "./keeper-fakes.ts";
import { ServiceProblem } from "./services/service.ts";

/** 测试里的内容一直不变，所以关掉“内容没变就跳过”，才看得出送没送 */
const ALWAYS = { rules: { ...DEFAULT_BACKUP_RULES, skipSame: false } };

it("备份-4：界面拿到的是服务的自我介绍，要填什么由服务自己说", () => {
  const { keeper, kind } = start();
  expect(keeper.view().kinds).toEqual([{ id: "cloud", name: "假网盘", about: "测试用", online: true, fields: kind.fields }]);
});

it("备份-7：没有启用服务时，不往外连", async () => {
  const { keeper, state, settled } = start();
  keeper.runDue();
  await settled();
  expect(state.opened).toEqual([]);
});

it("备份-12：启用时马上送一次，之后每天一次", async () => {
  const { add, added, files, keeper, settled, store } = start();
  const id = await add(ALWAYS);
  expect(files.size).toBe(1);
  expect(readBackup([...files.values()][0]!.toString()).workspace).toEqual(sampleWorkspace());
  const config = store.get();
  store.set({ ...config, services: config.services.map((service) => ({ ...service, lastSuccess: day(1).toISOString() })) });
  keeper.runDue(day(1, 23));
  expect(added()[0]!.busy).toBe(false);
  keeper.runDue(day(2, 0));
  await settled();
  expect(files.size).toBe(2);
  await keeper.run(id, day(2, 1));
  expect(added()[0]!.lastSuccess).toBe(day(2, 1).toISOString());
});

it("备份-13：同一个服务同时只送一次；一个动作太久没回应就算连不上", async () => {
  const { add, keeper, state } = start();
  const id = await add();
  const before = state.puts;
  await Promise.all([keeper.run(id), keeper.run(id)]);
  expect(state.puts).toBe(before + 1);
  await expect(step(new AbortController().signal, () => new Promise(() => undefined), 10)).rejects.toMatchObject({ reason: "unreachable" });
});

it("备份-14：取回来的不一样就不算成功，也不留下坏的", async () => {
  const { add, files, state, view } = start();
  state.spoil = true;
  const id = await add();
  expect(view(id)).toMatchObject({ lastSuccess: null, problem: { reason: "other" } });
  expect(files.size).toBe(0);
});

it("备份-15：没成功先隔 10 分钟，之后每小时再试，第二天马上再试", async () => {
  const { add, keeper, settled, state, view } = start();
  const id = await add(ALWAYS);
  state.problem = new ServiceProblem("unreachable", "断网了");
  await keeper.run(id, day(5));
  const tries = async (now: Date) => {
    const before = state.puts;
    keeper.runDue(now);
    await settled();
    return state.puts - before;
  };
  expect(view(id).retryAt).toBe(day(5, 9, 10).toISOString());
  expect(await tries(day(5, 9, 9))).toBe(0);
  expect(await tries(day(5, 9, 10))).toBe(1);
  expect(await tries(day(5, 10, 9))).toBe(0);
  expect(await tries(day(5, 10, 10))).toBe(1);
  expect(await tries(day(6, 0))).toBe(1);
  state.problem = null;
  expect(await tries(day(6, 9))).toBe(1);
  expect(view(id)).toMatchObject({ problem: null, retryAt: null });
});

it("备份-15：填得不对不自动重试；放不下的第二天再试", async () => {
  const { add, keeper, settled, state } = start();
  const id = await add(ALWAYS);
  const triesOn = async (now: Date) => {
    const before = state.puts;
    keeper.runDue(now);
    await settled();
    return state.puts - before;
  };
  state.problem = new ServiceProblem("full", "满了");
  await keeper.run(id, day(5));
  expect(await triesOn(day(5, 23))).toBe(0);
  state.problem = new ServiceProblem("wrong", "密码不对");
  expect(await triesOn(day(6))).toBe(1);
  expect(await triesOn(day(9))).toBe(0);
});

it("备份-17、备份-18：今天的都留着，更早的每天留最后一份，留 30 天；别的电脑和不认识的文件不动", async () => {
  const { add, files, keeper, store } = start();
  const id = await add();
  files.clear();
  const others = ["sagnex-ffffff-2020-01-01T00-00-00.000Z.enc", "照片.jpg", "sagnex-说明.json", "sagnex-ffffff-2020-01-01T00-00-00.000Z.enc.part"];
  for (const name of others) files.set(name, Buffer.from("别的"));
  store.set({ ...store.get(), device: "abc123" });
  const broken = "sagnex-abc123-2026-01-01T00-00-00.000Z.enc.part";
  files.set(broken, Buffer.from("半截"));
  for (let n = 1; n <= 32; n += 1) {
    await keeper.run(id, day(n, 9));
    await keeper.run(id, day(n, 18));
  }
  const own = (await keeper.shelf.list(id)).filter((backup) => backup.own);
  expect(files.has(broken)).toBe(false);
  // 30 天的最后一份，加上今天的另一份，和“至少留 5 份”保住的昨天那一份
  expect(own).toHaveLength(32);
  expect(own[0]!.savedAt).toBe(day(32, 18).toISOString());
  expect(own.at(-1)!.savedAt).toBe(day(3, 18).toISOString());
  for (const name of others) expect(files.has(name)).toBe(true);
});

it("备份-6：可以同时开几个，一个失败不影响另一个", async () => {
  const { add, keeper, settled, state, view } = start();
  const [first, second] = [await add(), await add({ name: "第二个" })];
  state.opened = [];
  keeper.turn(first, false);
  keeper.runDue(day(40));
  await settled();
  expect(state.opened).toHaveLength(1);
  state.problem = new Error("坏了");
  await keeper.run(first);
  state.problem = null;
  await keeper.run(second);
  expect(view(first).problem).not.toBeNull();
  expect(view(second).problem).toBeNull();
});

it("备份-19、备份-20：加密要先设密码，之后的服务共用；存出去的看不到内容", async () => {
  const { add, files, form, keeper, state } = start();
  await expect(keeper.add(form({ encrypted: true }))).rejects.toThrow("备份密码");
  expect(state.puts).toBe(0);
  await add({ encrypted: true, password: PASSWORD });
  await add({ encrypted: true, name: "第二个" });
  const [name, content] = [...files][0]!;
  expect(name).toMatch(/\.enc$/);
  expect(content.toString()).not.toContain("workspace");
  expect(keeper.view().hasPassword).toBe(true);
});

it("备份-23、备份-31：换密码后旧的备份要用旧密码，问到的密码不保存", async () => {
  const { add, keeper, store } = start();
  const id = await add({ encrypted: true, password: PASSWORD });
  const [backup] = await keeper.shelf.list(id);
  expect(await keeper.shelf.fetch(id, backup!.name, null)).toEqual({ text: BACKUP });
  await keeper.setPassword("换了一个新的密码");
  const saved = store.get().key;
  expect(await keeper.shelf.fetch(id, backup!.name, null)).toEqual({ locked: true });
  await expect(keeper.shelf.fetch(id, backup!.name, "不对的密码")).rejects.toThrow("打不开");
  expect(await keeper.shelf.fetch(id, backup!.name, PASSWORD)).toEqual({ text: BACKUP });
  expect(store.get().key).toEqual(saved);
});

it("备份-24：设置单独存，只有自己能读写；读不出来时放在一边，不覆盖", async () => {
  const { add, folder } = start();
  await add({ encrypted: true, password: PASSWORD });
  const file = path.join(folder, "backup-services.json");
  expect(statSync(file).mode & 0o777).toBe(0o600);
  expect(readFileSync(file, "utf8")).not.toContain(PASSWORD);
  expect(start(folder).added()).toHaveLength(1);
  writeFileSync(file, "{坏了");
  expect(start(folder).keeper.view()).toMatchObject({ services: [{ name: "这台电脑" }], attention: true, lost: true });
  expect(readdirSync(folder)).toEqual([expect.stringMatching(/Z-backup-services\.json$/)]);
});

it("备份-25、备份-26：密码不给界面，空着就用原来的；改了地址要重新填", async () => {
  const { add, keeper, state, view, settled } = start();
  const id = await add();
  expect(JSON.stringify(keeper.view())).not.toContain("秘密口令");
  expect(view(id)).toMatchObject({ values: { url: "https://a.example" }, savedSecrets: ["token"] });
  await keeper.edit(id, { name: "改了名", values: { url: "https://b.example", token: "再填一次" } });
  await settled();
  expect(state.opened.at(-1)).toEqual({ url: "https://b.example", token: "再填一次" });
  const before = state.puts;
  await keeper.edit(id, { name: "又改名", values: { url: "https://b.example", token: "" } });
  expect(view(id).name).toBe("又改名");
  expect(state.puts).toBe(before);
  await keeper.run(id);
  expect(state.opened.at(-1)).toEqual({ url: "https://b.example", token: "再填一次" });
  await expect(keeper.edit(id, { name: "网盘", values: { url: "https://evil.example", token: "" } })).rejects.toThrow("重新填写密码");
  expect(state.opened.some(({ url }) => url === "https://evil.example")).toBe(false);
});

it("备份-27：出了意外时，说明和记录里都没有密码", async () => {
  const { add, keeper, logs, state, view } = start();
  const id = await add();
  const log = vi.spyOn(console, "error").mockReturnValue();
  state.problem = new Error("https://a.example 秘密口令 不对");
  await keeper.run(id);
  expect(view(id).problem?.text).toBe("出了意外的问题");
  await expect(keeper.shelf.list(id)).rejects.toThrow("出了意外的问题");
  expect(JSON.stringify(log.mock.calls) + logs.read()).not.toMatch(/秘密口令|a\.example/);
  expect(logs.view().problems).toMatchObject([{ place: "backup", name: "Error", text: "" }]);
  expect(logs.read()).toContain('"kind":"backup","service":"cloud","result":"other"');
});

it("备份-29：移除时删掉本机的密码，不删那边的备份", async () => {
  const { add, files, folder, keeper } = start();
  const id = await add();
  keeper.remove(id);
  expect(files.size).toBe(1);
  expect(readFileSync(path.join(folder, "backup-services.json"), "utf8")).not.toContain("秘密口令");
});

it("设置-7：连续 3 天没成功，或填得不对时提醒，成功后消失", async () => {
  const { add, keeper, state } = start();
  const id = await add();
  state.problem = new ServiceProblem("unreachable", "断网了");
  for (const n of [5, 6]) await keeper.run(id, day(n));
  await keeper.run(id, day(6, 12));
  expect(keeper.view().attention).toBe(false);
  await keeper.run(id, day(7));
  expect(keeper.view().attention).toBe(true);
  keeper.turn(id, false);
  expect(keeper.view().attention).toBe(false);
  state.problem = null;
  await keeper.run(id);
  state.problem = new ServiceProblem("wrong", "密码不对");
  keeper.turn(id, true);
  await vi.waitFor(() => expect(keeper.view().attention).toBe(true));
});

it("没通过测试时什么都不保存；只能取列出来的备份", async () => {
  const { add, form, keeper, state } = start();
  state.problem = new ServiceProblem("wrong", "密码不对");
  await expect(keeper.add(form({ encrypted: true, password: PASSWORD }))).rejects.toThrow("存文件时没有成功：密码不对");
  expect(keeper.view()).toMatchObject({ services: [{ name: "这台电脑" }], hasPassword: false });
  state.problem = null;
  const id = await add();
  await expect(keeper.shelf.fetch(id, "../../etc/passwd", null)).rejects.toThrow("不在了");
});
