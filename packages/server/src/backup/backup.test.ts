import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { DEFAULT_SETTINGS, NO_FILTER } from "@sagnex/domain";
import { sampleWorkspace } from "@sagnex/domain/testing";
import { describe, expect, it } from "vitest";
import { openStorage } from "../storage/database.ts";
import { readSettings } from "../storage/settings-store.ts";
import { readWorkspace } from "../storage/workspace-store.ts";
import { temporaryFolder } from "../testing.ts";
import { importWorkspace } from "./import-workspace.ts";
import { makeBackup, readBackup } from "./backup-file.ts";
import { exportBackup, previewRestore, restoreBackup } from "./restore.ts";

describe("整份替换", () => {
  it("写入空数据库，不产生备份", () => {
    const storage = openStorage(temporaryFolder());
    expect(importWorkspace(storage, sampleWorkspace())).toBeNull();
    expect(readWorkspace(storage.db)).toEqual(sampleWorkspace());
    storage.db.close();
  });

  it("已有数据时先备份再替换", () => {
    const folder = temporaryFolder();
    const storage = openStorage(folder);
    importWorkspace(storage, sampleWorkspace());
    const next = { ...sampleWorkspace(), notes: [] };
    expect(importWorkspace(storage, next)).toContain("before-import");
    expect(readWorkspace(storage.db)).toEqual(next);
    storage.db.close();
    expect(readdirSync(path.join(folder, "backups"))).toHaveLength(1);
  });

  it("写到一半失败时，原来的数据不变", () => {
    const storage = openStorage(temporaryFolder());
    importWorkspace(storage, sampleWorkspace());
    const broken = sampleWorkspace();
    broken.cardTags[0]!.tagId = "不存在";
    expect(() => importWorkspace(storage, broken)).toThrow();
    expect(readWorkspace(storage.db)).toEqual(sampleWorkspace());
    storage.db.close();
  });
});

describe("备份和恢复", () => {
  const TIME = "2026-12-30T00:00:00.000Z";
  const full = () => {
    const workspace = sampleWorkspace();
    workspace.savedFilters.push({ id: "f1", name: "常看", filter: NO_FILTER, createdAt: TIME, updatedAt: TIME, rev: 1 });
    return workspace;
  };

  it("导出再读回来，内容完全一样", () => {
    const settings = { ...DEFAULT_SETTINGS, dueDays: 30 as const };
    expect(readBackup(makeBackup(full(), settings, TIME))).toEqual({ exportedAt: TIME, workspace: full(), settings });
  });

  it("拒绝被改过、不完整、对不上和来自更新版本的备份", () => {
    const text = makeBackup(full(), DEFAULT_SETTINGS, TIME);
    expect(() => readBackup(text.replace("年终总结", "别的"))).toThrow("校验码不一致");
    expect(() => readBackup(text.replace('"version":2', '"version":3'))).toThrow("更新的版本");
    expect(() => readBackup('{"format":"sagnex-backup","version":1}')).toThrow("不完整");
    expect(() => readBackup("{}")).toThrow("不是 Sagnex 的备份文件");
    expect(() => readBackup("{")).toThrow("不是有效的 JSON");
    expect(() => readBackup(makeBackup({ ...full(), cards: [] }, DEFAULT_SETTINGS, TIME))).toThrow("对不上");
  });

  it("先看数量再恢复，恢复前的数据能用同样的办法换回来", () => {
    const storage = openStorage(temporaryFolder());
    importWorkspace(storage, full());
    const text = makeBackup({ ...full(), notes: [] }, { ...DEFAULT_SETTINGS, dueDays: 7 }, TIME);
    const preview = previewRestore(storage, text);
    expect(preview).toMatchObject({ now: { notes: 1 }, file: { notes: 0, savedFilters: 1 } });
    expect(readWorkspace(storage.db)).toEqual(full());

    const saved = restoreBackup(storage, text, preview.stamp)!;
    expect(readWorkspace(storage.db).notes).toEqual([]);
    expect(readSettings(storage.db).dueDays).toBe(7);

    const old = readFileSync(saved, "utf8");
    restoreBackup(storage, old, previewRestore(storage, old).stamp);
    expect(readWorkspace(storage.db)).toEqual(full());
    expect(readSettings(storage.db)).toEqual(DEFAULT_SETTINGS);
    storage.db.close();
  });

  it("检查之后数据又变了，就不恢复", () => {
    const storage = openStorage(temporaryFolder());
    const text = exportBackup(storage);
    const { stamp } = previewRestore(storage, text);
    importWorkspace(storage, full());
    expect(() => restoreBackup(storage, text, stamp)).toThrow("重新选择文件");
    expect(readWorkspace(storage.db)).toEqual(full());
    storage.db.close();
  });
});
