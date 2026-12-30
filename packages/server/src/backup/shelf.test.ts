import { expect, it } from "vitest";
import { day, PASSWORD, start } from "./keeper-fakes.ts";
import { ServiceProblem } from "./services/service.ts";

const OTHER = "sagnex-ffffff-2026-01-01T00-00-00.000Z.enc";

/** 一个服务，里面有这台电脑的 3 份、别的电脑的 1 份，和一张照片。 */
async function ready() {
  const all = start();
  const id = await all.add();
  all.files.clear();
  for (const n of [1, 2, 3]) await all.keeper.run(id, day(n));
  all.files.set(OTHER, Buffer.from("别的电脑"));
  all.files.set("照片.jpg", Buffer.from("照片"));
  return { ...all, id, shelf: all.keeper.shelf };
}

it("备份-38：从新到旧列出全部备份和大小，不认识的不列；一共几份、多大也记下来", async () => {
  const { files, id, shelf, view } = await ready();
  const backups = await shelf.list(id);
  expect(backups.map(({ savedAt }) => savedAt)).toEqual([day(3), day(2), day(1), new Date("2026-01-01T00:00:00Z")].map((at) => at.toISOString()));
  expect(backups.at(-1)).toEqual({ name: OTHER, savedAt: "2026-01-01T00:00:00.000Z", own: false, encrypted: true, bytes: 12, pinned: false, reason: null });
  const bytes = [...files].filter(([name]) => name.startsWith("sagnex-")).reduce((sum, [, content]) => sum + content.length, 0);
  expect(view(id).stock).toEqual({ count: 4, bytes });
});

it("备份-39：删一份或几份，别的电脑存的也能删，不认识的文件删不到；正在备份时不能删", async () => {
  const { files, id, keeper, shelf, view } = await ready();
  const [newest, second] = await shelf.list(id);
  await shelf.remove(id, [second!.name, OTHER, "照片.jpg", "已经没有的"]);
  expect((await shelf.list(id)).map(({ name }) => name)).toEqual([newest!.name, expect.any(String)]);
  expect(files.has("照片.jpg")).toBe(true);
  expect(view(id).stock?.count).toBe(2);
  const running = keeper.run(id);
  await expect(shelf.remove(id, [newest!.name])).rejects.toThrow("正在备份");
  await running;
});

it("备份-40：标成一直保留以后，自动清理不删；取消后照常清理", async () => {
  const { id, keeper, setRules, shelf } = await ready();
  await setRules(id, { keepDays: 7, keepAtLeast: 3 });
  const first = (await shelf.list(id))[2]!.name;
  shelf.pin(id, first, true);
  const has = async () => (await shelf.list(id)).some(({ name }) => name === first);
  for (let n = 21; n <= 25; n += 1) await keeper.run(id, day(n));
  expect((await shelf.list(id)).filter(({ pinned }) => pinned).map(({ name }) => name)).toEqual([first]);
  shelf.pin(id, first, false);
  expect(await has()).toBe(true);
  await keeper.run(id, day(26));
  expect(await has()).toBe(false);
});

it("备份-41：原样给出那份文件，加密的还是加密的；只能取列出来的", async () => {
  const { add, files, keeper } = start();
  const id = await add({ encrypted: true, password: PASSWORD });
  const [name, content] = [...files][0]!;
  expect((await keeper.shelf.read(id, name)).equals(content)).toBe(true);
  await expect(keeper.shelf.read(id, "照片.jpg")).rejects.toThrow("不在了");
});

it("备份-37、备份-38：连不上时说明原因，不当成没有备份", async () => {
  const { id, shelf, state, view } = await ready();
  await shelf.list(id);
  state.problem = new ServiceProblem("unreachable", "找不到这个文件夹");
  await expect(shelf.list(id)).rejects.toThrow("找不到这个文件夹。");
  await expect(shelf.wouldRemove(id, view(id).rules)).rejects.toThrow("找不到这个文件夹。");
  expect(view(id).stock?.count).toBe(4);
});
