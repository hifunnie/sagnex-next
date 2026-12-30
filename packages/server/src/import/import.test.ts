import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { DEFAULT_SETTINGS, findProblems } from "@sagnex/domain";
import { describe, expect, it } from "vitest";
import { openStorage } from "../storage/database.ts";
import { readSettings } from "../storage/settings-store.ts";
import { readWorkspace } from "../storage/workspace-store.ts";
import { temporaryFolder } from "../testing.ts";
import { compare } from "./compare.ts";
import { importTaskflow } from "./import-taskflow.ts";
import { planDueMoves } from "./convert.ts";
import { readTaskflow } from "./taskflow-source.ts";

const T = "'2026-12-01T01:00:00.000Z'";
/** 和 taskflow 一样的表，只写测试用得到的约束。 */
const OLD = `
CREATE TABLE cards (id TEXT PRIMARY KEY, title TEXT, description TEXT, dueAt TEXT, archivedAt TEXT, createdAt TEXT, updatedAt TEXT, rev INTEGER);
CREATE TABLE streams (id TEXT PRIMARY KEY, cardId TEXT, title TEXT, description TEXT, archivedAt TEXT, createdAt TEXT, updatedAt TEXT, rev INTEGER);
CREATE TABLE tasks (id TEXT PRIMARY KEY, streamId TEXT, title TEXT, description TEXT, status TEXT, priority TEXT, dueAt TEXT, completedAt TEXT, createdAt TEXT, updatedAt TEXT, rev INTEGER);
CREATE TABLE status_events (id TEXT PRIMARY KEY, taskId TEXT, seq INTEGER, fromStatus TEXT, toStatus TEXT, "desc" TEXT, cardIdAtTime TEXT, occurredAt TEXT, batchId TEXT, createdAt TEXT, rev INTEGER);
CREATE TABLE hard_links (fromTaskId TEXT, toTaskId TEXT, createdAt TEXT);
CREATE TABLE soft_links (id TEXT PRIMARY KEY, fromType TEXT, fromId TEXT, toType TEXT, toId TEXT, description TEXT, createdAt TEXT, updatedAt TEXT, rev INTEGER);
CREATE TABLE notes (id TEXT PRIMARY KEY, targetType TEXT, targetId TEXT, cardIdAtWrite TEXT, content TEXT, createdAt TEXT, updatedAt TEXT, rev INTEGER);
CREATE TABLE tags (id TEXT PRIMARY KEY, name TEXT, normalizedKey TEXT, color TEXT, createdAt TEXT, updatedAt TEXT, rev INTEGER);
CREATE TABLE card_tags (cardId TEXT, tagId TEXT, createdAt TEXT);
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE saved_filters (id TEXT PRIMARY KEY, name TEXT, filter TEXT, createdAt TEXT, updatedAt TEXT, rev INTEGER);
INSERT INTO cards VALUES ('c1', '学英语', '测试', '2027-01-04', NULL, ${T}, ${T}, 1), ('c2', '搬家', '说明', '2026-12-28', NULL, ${T}, ${T}, 1),
  ('c3', '空的', NULL, '2027-02-01', NULL, ${T}, ${T}, 1), ('c4', '没有日期', NULL, NULL, NULL, ${T}, ${T}, 1);
INSERT INTO streams VALUES ('s1', 'c1', NULL, NULL, NULL, ${T}, ${T}, 1), ('s2', 'c2', '收拾', NULL, NULL, ${T}, ${T}, 1);
INSERT INTO tasks VALUES ('t1', 's1', '阅读', NULL, 'in_progress', 'normal', NULL, NULL, ${T}, ${T}, 2),
  ('t2', 's2', '打包', NULL, 'todo', 'high', '2026-12-27', NULL, ${T}, ${T}, 1), ('t3', 's2', '搬', NULL, 'todo', 'low', NULL, NULL, ${T}, ${T}, 1);
INSERT INTO status_events VALUES ('e1', 't1', 1, 'todo', 'in_progress', '开始', 'c1', ${T}, NULL, ${T}, 1);
INSERT INTO hard_links VALUES ('t2', 't3', ${T});
INSERT INTO soft_links VALUES ('l1', 'card', 'c1', 'task', 't2', NULL, ${T}, ${T}, 1);
INSERT INTO notes VALUES ('n1', 'task', 't2', 'c2', '箱子不够', ${T}, NULL, 1);
INSERT INTO tags VALUES ('g1', 'Home', 'home', 'amber', ${T}, ${T}, 1);
INSERT INTO card_tags VALUES ('c2', 'g1', ${T});
INSERT INTO settings VALUES ('dueDays', '30');
PRAGMA user_version = 3;`;

function oldFile(change = ""): string {
  const file = path.join(temporaryFolder(), "old.sqlite");
  const db = new DatabaseSync(file);
  db.exec(OLD + change);
  db.close();
  return file;
}
const digest = (file: string) => createHash("sha256").update(readFileSync(file)).digest("hex");

describe("复制现在这版的数据", () => {
  it("逐项一致，截止日期按文档处理，原来的文件不变", () => {
    const file = oldFile();
    const before = [digest(file), readdirSync(path.dirname(file))];
    const storage = openStorage(temporaryFolder());
    const { report, moves, backup } = importTaskflow(storage, file);
    const ws = readWorkspace(storage.db);
    expect(findProblems(ws)).toEqual([]);
    expect(ws.cards.map((card) => card.description)).toEqual(["测试", "说明\n原截止日期：2026-12-28", "原截止日期：2027-02-01", null]);
    expect(ws.tasks.map((task) => task.dueAt)).toEqual(["2027-01-04", "2026-12-27", null]);
    expect(moves.map((move) => move.taskId)).toEqual(["t1", null, null]);
    expect([backup, report.dropped]).toEqual([null, 4]);
    expect(report.tables.map((row) => [row.before, row.after])).toEqual([[4, 4], [2, 2], [3, 3], [1, 1], [1, 1], [1, 1], [1, 1], [1, 1], [1, 1], [0, 0]]);
    expect(readSettings(storage.db)).toEqual({ ...DEFAULT_SETTINGS, dueDays: 30 });
    expect([digest(file), readdirSync(path.dirname(file))]).toEqual(before);
    storage.db.close();
  });

  it("已经有数据时不会直接替换；确定替换时先备份", () => {
    const file = oldFile();
    const storage = openStorage(temporaryFolder());
    importTaskflow(storage, file);
    expect(() => importTaskflow(storage, file)).toThrow("--replace");
    expect(importTaskflow(storage, file, true).backup).toContain("before-import");
    storage.db.close();
  });

  it.each([
    ["不再保存的内容算不出同样的结果", "UPDATE notes SET cardIdAtWrite = 'c1';", "cardIdAtWrite 不一致"],
    ["数据前后对不上", "UPDATE tasks SET status = 'paused' WHERE id = 't3';", "对不上"],
    ["有保存的筛选", `INSERT INTO saved_filters VALUES ('f1', '常看', '{}', ${T}, ${T}, 1);`, "保存的筛选"],
    ["不认识的版本", "PRAGMA user_version = 4;", "不认识"],
  ])("%s时全部取消", (_, change, message) => {
    const storage = openStorage(temporaryFolder());
    expect(() => importTaskflow(storage, oldFile(change))).toThrow(message);
    expect(Object.values(readWorkspace(storage.db)).flat()).toEqual([]);
    storage.db.close();
  });

  it("核对能发现改动、缺少和多出来的内容", () => {
    const file = oldFile();
    const storage = openStorage(temporaryFolder());
    importTaskflow(storage, file);
    const old = readTaskflow(file);
    const moves = planDueMoves(old);
    const problems = () => compare(old, storage.db, moves).problems.join("\n");
    expect(problems()).toBe("");
    storage.db.exec("UPDATE tasks SET title = 'x' WHERE id = 't2'; UPDATE cards SET description = '说明' WHERE id = 'c2'; DELETE FROM notes");
    expect(problems()).toBe("cards c2 的 description 不一致\ntasks t2 的 title 不一致\nnotes 的数量不同：1 和 0\nnotes 少了 n1");
    expect(compare(old, storage.db, []).problems.join()).toContain("没有去处");
    storage.db.close();
  });
});
