import { execFile } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { commandInputs, type Workspace } from "@sagnex/domain";
import { beforeAll, describe, expect, it } from "vitest";
import { temporaryFolder } from "../testing.ts";
import { accept } from "./accept.ts";
import { missingCases } from "./cases.ts";
import { expectedFrom } from "./changes.ts";
import { versionsToTry } from "./versions.ts";

const MAKER = fileURLToPath(new URL("make.ts", import.meta.url));
const SEEDS = [1, 1, 2, 3];
/** 造一份约 3 秒，和别的检查一起跑时会慢很多。 */
const LONGEST_MS = 60_000;

interface Made {
  workspace: Workspace;
  done: Record<string, number>;
}
const read = (folder: string) => JSON.parse(readFileSync(path.join(folder, "read.json"), "utf8")) as Made;

describe("旧版造数据，新版验收", { timeout: LONGEST_MS }, () => {
  let root: string;
  const folderOf = (at: number) => path.join(root, String(at));
  const make = async (at: number) => {
    mkdirSync(folderOf(at));
    await promisify(execFile)(process.execPath, [MAKER, folderOf(at), String(SEEDS[at])]);
  };
  beforeAll(async () => {
    root = mkdtempSync(path.join(tmpdir(), "sagnex-test-"));
    // 一次只开两个，不和同时在跑的浏览器测试抢。
    for (const pair of [[0, 1], [2, 3]]) await Promise.all(pair.map(make));
    return () => rmSync(root, { recursive: true });
  }, LONGEST_MS);

  it("部署-29 同一个编号造出来的一样，换一个就不一样；每种操作都用到，该有的情况都有", () => {
    const made = SEEDS.map((_, at) => read(folderOf(at)));
    const [one, again, two] = made as [Made, Made, Made];
    expect(again).toEqual(one);
    expect(two.workspace).not.toEqual(one.workspace);
    const done = new Set(made.flatMap(({ done: names }) => Object.keys(names)));
    expect(Object.keys(commandInputs).filter((name) => !done.has(name))).toEqual([]);
    expect(missingCases(made.map(({ workspace }) => workspace))).toEqual([]);
  });

  it("部署-31 写法相同的各版里取最后一个", () => {
    const formats: Record<string, string> = { v4: "乙", v3: "乙", v2: "甲", v1: "甲" };
    expect(versionsToTry(Object.keys(formats), (tag) => formats[tag] ?? "")).toEqual(["v4", "v2"]);
  });

  describe("部署-30 验收", () => {
    /** 在造好的数据上改一处，就像新版有问题。 */
    const spoiled = (sql: string) => {
      const folder = temporaryFolder();
      cpSync(folderOf(0), folder, { recursive: true });
      const db = new DatabaseSync(path.join(folder, "sagnex.sqlite"), { enableForeignKeyConstraints: false });
      db.exec(sql);
      db.close();
      return folder;
    };

    it("部署-30 没有问题时通过，并且接着做了不少步", () => {
      expect(accept(spoiled(""), 1)).toBeGreaterThan(50);
    });

    it.each([
      ["少了一条备注", "DELETE FROM notes WHERE id = (SELECT min(id) FROM notes)", "内容变了"],
      ["改了一个字", "UPDATE cards SET title = title || '。' WHERE id = (SELECT min(id) FROM cards)", "内容变了"],
      ["内容的写法不对", "UPDATE tasks SET dueAt = '明天' WHERE id = (SELECT min(id) FROM tasks)", "读不出来"],
      ["设置变了", "UPDATE settings SET value = '7' WHERE key = 'dueDays'; UPDATE settings SET value = '\"reduce\"' WHERE key = 'motion'; UPDATE settings SET value = 'true' WHERE key = 'blur'", "设置变了"],
      ["数据库太新", "PRAGMA user_version = 99", "打不开或升级不了"],
    ])("部署-30 %s时，说明是哪一项", (_, sql, reason) => {
      expect(() => accept(spoiled(sql), 1)).toThrow(reason);
    });

    it("部署-30 备份文件坏了也查得出来", () => {
      const folder = spoiled("");
      writeFileSync(path.join(folder, "backup.json"), "{}");
      expect(() => accept(folder, 1)).toThrow("备份文件读不了");
    });

    it("部署-30 有意改变的，只用在比它旧的数据上", () => {
      const old = { hardLinks: [{ fromTaskId: "a" }] };
      expect(expectedFrom(old, 1)).toEqual({ hardLinks: [{ fromTaskId: "a", description: null }] });
      expect(expectedFrom(old, 2)).toBe(old);
    });
  });
});
