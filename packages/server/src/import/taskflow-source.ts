import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync, type SQLOutputValue } from "node:sqlite";

export type OldRow = Record<string, SQLOutputValue>;
/** taskflow 每张表的全部内容，表名和新版一样。 */
export type OldTables = Record<string, OldRow[]>;

const TABLES = ["cards", "streams", "tasks", "status_events", "hard_links", "soft_links", "notes", "tags", "card_tags", "saved_filters", "settings"];
const OLD_VERSION = 3;

const digest = (file: string) => (existsSync(file) ? createHash("sha256").update(readFileSync(file)).digest("hex") : "");

/** 读出 taskflow 的全部内容。先把文件复制到临时文件夹，只打开复制的那份，所以不会改动原来的文件。 */
export function readTaskflow(file: string): OldTables {
  if (!existsSync(file)) throw new Error(`找不到数据文件：${file}`);
  const folder = mkdtempSync(path.join(tmpdir(), "sagnex-import-"));
  try {
    const copy = path.join(folder, "copy.sqlite");
    const parts = ["", "-wal"].map((suffix) => [file + suffix, copy + suffix] as const);
    const before = parts.map(([from]) => digest(from));
    for (const [from, to] of parts) if (existsSync(from)) copyFileSync(from, to);
    const same = parts.every(([from, to], index) => digest(from) === before[index] && digest(to) === before[index]);
    if (!same) throw new Error("复制时数据正在变化，请过一会儿再试。");
    const db = new DatabaseSync(copy);
    try {
      const version = Number(db.prepare("PRAGMA user_version").get()?.["user_version"]);
      if (version !== OLD_VERSION) throw new Error(`不认识的数据版本：${version}`);
      return Object.fromEntries(TABLES.map((table) => [table, db.prepare(`SELECT * FROM ${table}`).all()]));
    } finally {
      db.close();
    }
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}
