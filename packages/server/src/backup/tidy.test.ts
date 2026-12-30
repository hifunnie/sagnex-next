import { type BackupRules, DEFAULT_BACKUP_RULES, type StoredBackup } from "@sagnex/domain";
import { expect, it } from "vitest";
import { day } from "./keeper-fakes.ts";
import { outdated } from "./tidy.ts";

const MB = 1_000_000;
const TODAY = day(100, 12);
/** 名称就是“第几天-几点”，从新到旧。 */
const backup = (n: number, hour = 9, change: Partial<StoredBackup> = {}): StoredBackup => ({
  name: `${n}-${hour}`, savedAt: day(n, hour).toISOString(), own: true, encrypted: true, bytes: MB, pinned: false, reason: null, ...change,
});
const removed = (backups: StoredBackup[], change: Partial<BackupRules> = {}) => outdated(backups, { ...DEFAULT_BACKUP_RULES, keepAtLeast: 3, ...change }, TODAY);

it("备份-17：今天的都留着，更早的每天只留最后一份", () => {
  const today = [11, 10, 9, 8, 7].map((hour) => backup(100, hour));
  expect(removed([...today, backup(99, 18), backup(99, 9), backup(98)])).toEqual(["99-9"]);
});

it("备份-34：留多久按天算，也可以一直留着", () => {
  const backups = [100, 99, 98, 94, 93, 71, 70].map((n) => backup(n));
  expect(removed(backups, { keepDays: 7 })).toEqual(["93-9", "71-9", "70-9"]);
  expect(removed(backups)).toEqual(["70-9"]);
  expect(removed(backups, { keepDays: null })).toEqual([]);
});

it("备份-36：至少留几份最优先，空间不够时从最旧的开始删", () => {
  const old = [20, 19, 18, 17].map((n) => backup(n));
  expect(removed(old)).toEqual(["17-9"]);
  const big = [100, 99, 98, 97, 96].map((n) => backup(n, 9, { bytes: 4 * MB }));
  expect(removed(big, { maxMb: 10 })).toEqual(["97-9", "96-9"]);
  const huge = [100, 99, 98].map((n) => backup(n, 9, { bytes: 90 * MB }));
  expect(removed(huge, { maxMb: 10 })).toEqual([]);
});

it("备份-40、备份-44：“一直保留”的不清理，但算进占用的空间；别的电脑存的、恢复前和更新前存的不管", () => {
  const recent = [100, 99, 98].map((n) => backup(n));
  expect(removed([...recent, backup(5, 9, { pinned: true }), backup(4, 9, { own: false }), backup(3)])).toEqual(["3-9"]);
  expect(removed([...recent, backup(5, 9, { reason: "restore" }), backup(4, 9, { reason: "update" })])).toEqual([]);
  const pinned = backup(90, 9, { pinned: true, bytes: 9 * MB });
  expect(removed([...recent, backup(97), pinned], { maxMb: 10 })).toEqual(["97-9"]);
});
