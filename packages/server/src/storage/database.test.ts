import { copyFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { sampleWorkspace } from "@sagnex/domain/testing";
import { describe, expect, it } from "vitest";
import { temporaryFolder } from "../testing.ts";
import { openStorage } from "./database.ts";
import { schemaVersion } from "./migrate.ts";
import { type Migration, MIGRATIONS } from "./migrations.ts";
import { readWorkspace, replaceWorkspace } from "./workspace-store.ts";

const addColumn: Migration = { name: "加一列", up: (db) => db.exec("ALTER TABLE cards ADD COLUMN color TEXT") };
const wreck: Migration = {
  name: "改到一半出错",
  up: (db) => {
    db.exec("DELETE FROM notes");
    db.exec("这不是有效的语句");
  },
};
const orphan: Migration = { name: "弄丢卡片", up: (db) => db.exec("DELETE FROM cards") };

function folderWithData(): string {
  const folder = temporaryFolder();
  const { db } = openStorage(folder);
  replaceWorkspace(db, sampleWorkspace());
  db.close();
  return folder;
}

const backupsIn = (folder: string) => readdirSync(path.join(folder, "backups"));

describe("数据库", () => {
  it("新建后能存能取，内容不变，只有自己能读", () => {
    const folder = folderWithData();
    const { db } = openStorage(folder);
    expect(readWorkspace(db)).toEqual(sampleWorkspace());
    expect(schemaVersion(db)).toBe(MIGRATIONS.length);
    db.close();
    expect(statSync(folder).mode & 0o777).toBe(0o700);
    expect(statSync(path.join(folder, "sagnex.sqlite")).mode & 0o777).toBe(0o600);
    expect(backupsIn(folder)).toEqual([]);
  });

  it("升级前先备份，升级后数据还在", () => {
    const folder = folderWithData();
    const { db } = openStorage(folder, [...MIGRATIONS, addColumn]);
    expect(schemaVersion(db)).toBe(MIGRATIONS.length + 1);
    expect(readWorkspace(db)).toEqual(sampleWorkspace());
    db.close();
    expect(backupsIn(folder)).toHaveLength(1);
  });

  it.each([
    ["中途出错", wreck, "改到一半出错"],
    ["弄断关联", orphan, "关联不完整"],
  ])("升级%s时，前面的步骤也一起撤销", (_, broken, message) => {
    const folder = folderWithData();
    expect(() => openStorage(folder, [...MIGRATIONS, addColumn, broken])).toThrow(message);
    const { db } = openStorage(folder);
    expect(schemaVersion(db)).toBe(MIGRATIONS.length);
    expect(readWorkspace(db)).toEqual(sampleWorkspace());
    expect(db.prepare("SELECT * FROM cards").get()).not.toHaveProperty("color");
    db.close();
  });

  it("备份可以直接当数据库打开", () => {
    const folder = folderWithData();
    const storage = openStorage(folder);
    const copy = storage.backUp("test");
    storage.db.exec("DELETE FROM notes");
    storage.db.close();
    expect(statSync(copy).mode & 0o777).toBe(0o600);

    const restored = temporaryFolder();
    copyFileSync(copy, path.join(restored, "sagnex.sqlite"));
    const { db } = openStorage(restored);
    expect(readWorkspace(db)).toEqual(sampleWorkspace());
    db.close();
  });

  it("不打开比程序更新的数据库", () => {
    const folder = folderWithData();
    openStorage(folder, [...MIGRATIONS, addColumn]).db.close();
    expect(() => openStorage(folder)).toThrow("请使用更新的程序");
  });
});
