import { Refusal } from "@sagnex/domain";
import { expect, it } from "vitest";
import { isLocked, lock, makeKey, unlock } from "./lock.ts";

const TEXT = JSON.stringify({ 计划: "去云南".repeat(500) });

it("备份-21：只靠文件和密码就能打开，看不到原来的内容", async () => {
  const file = lock(TEXT, await makeKey("我的备份密码"));
  expect(isLocked(file)).toBe(true);
  expect(isLocked(TEXT)).toBe(false);
  expect(file).not.toContain("云南");
  expect(await unlock(file, "我的备份密码")).toBe(TEXT);
});

it("同一份内容每次加密出来都不一样", async () => {
  const key = await makeKey("我的备份密码");
  expect(lock(TEXT, key)).not.toBe(lock(TEXT, key));
  expect(await unlock(lock(TEXT, key), key)).toBe(TEXT);
});

it("备份-22：密码不对、改过、不完整、太新的都打不开", async () => {
  const key = await makeKey("我的备份密码");
  const file = lock(TEXT, key);
  expect(await unlock(file, "别的密码")).toBeNull();
  expect(await unlock(file, await makeKey("我的备份密码"))).toBeNull();
  const parts = JSON.parse(file) as Record<string, string | number>;
  const change = (part: string, value: string | number) => JSON.stringify({ ...parts, [part]: value });
  const flipped = `${String(parts["data"]).startsWith("A") ? "B" : "A"}${String(parts["data"]).slice(1)}`;
  expect(await unlock(change("data", flipped), key)).toBeNull();
  expect(await unlock(change("cost", 2 ** 15), key)).toBeNull();
  expect(await unlock(change("tag", ""), key)).toBeNull();
  await expect(unlock(file.slice(0, -10), key)).rejects.toThrow(Refusal);
  await expect(unlock(change("cost", 2 ** 30), "我的备份密码")).rejects.toThrow(Refusal);
  await expect(unlock(change("version", 2), key)).rejects.toThrow("更新的版本");
});
