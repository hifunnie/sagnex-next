import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { sampleWorkspace } from "@sagnex/domain/testing";
import { expect, it, vi } from "vitest";
import { openStorage } from "../storage/database.ts";
import { replaceWorkspace } from "../storage/workspace-store.ts";
import { temporaryFolder } from "../testing.ts";
import { readBackup } from "./backup-file.ts";
import { backUpDaily, keepDailyBackups } from "./daily.ts";

function start() {
  const folder = temporaryFolder();
  const storage = openStorage(folder);
  replaceWorkspace(storage.db, sampleWorkspace());
  const backups = path.join(folder, "backups");
  return { storage, files: () => readdirSync(backups).toSorted(), read: (file: string) => readFileSync(path.join(backups, file), "utf8") };
}
const day = (n: number, hour = 9) => new Date(2027, 0, n, hour);

it("备份-1：同一天只备份一次，到了新的一天再备份", () => {
  const { storage, files } = start();
  backUpDaily(storage, day(1));
  backUpDaily(storage, day(1, 23));
  expect(files()).toHaveLength(1);
  backUpDaily(storage, day(2, 0));
  expect(files()).toHaveLength(2);
});

it("备份-2：只留最近 30 份，不删其他备份", () => {
  const { storage, files } = start();
  storage.saveFile("before-import.json", "{}", day(0));
  for (let n = 1; n <= 32; n += 1) backUpDaily(storage, day(n));
  expect(files()).toHaveLength(31);
  expect(files()[0]).toContain("before-import");
  expect(storage.savedFiles("daily.json")[0]?.savedAt).toEqual(day(3));
});

it("备份-3：能用来恢复；失败时程序照常运行", () => {
  const { storage, files, read } = start();
  keepDailyBackups(storage)();
  expect(readBackup(read(files()[0]!)).workspace).toEqual(sampleWorkspace());

  const log = vi.spyOn(console, "error").mockReturnValue();
  storage.db.close();
  const broken = { ...storage, savedFiles: () => [] };
  expect(() => keepDailyBackups(broken)()).not.toThrow();
  expect(log).toHaveBeenCalledOnce();
});
