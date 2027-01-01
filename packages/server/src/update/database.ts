import { copyFileSync, existsSync, rmSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

export const DATABASE = "sagnex.sqlite";

function open<T>(file: string, use: (db: DatabaseSync) => T): T {
  const db = new DatabaseSync(file);
  try {
    return use(db);
  } finally {
    db.close();
  }
}

/** 复制一份完整的数据库。还没有数据时不用复制。 */
export function copyDatabase(folder: string, target: string): void {
  const file = path.join(folder, DATABASE);
  if (existsSync(file)) open(file, (db) => db.prepare("VACUUM INTO ?").run(target));
}

const versionOf = (file: string) => open(file, (db) => Number(db.prepare("PRAGMA user_version").get()?.["user_version"]));

/** 新版升级过数据库，旧版就打不开，要换回更新前的那份。没升级过的不动。 */
export function restoreDatabase(folder: string, saved: string): void {
  const file = path.join(folder, DATABASE);
  if (!existsSync(saved) || !existsSync(file) || versionOf(saved) === versionOf(file)) return;
  for (const end of ["-wal", "-shm"]) rmSync(file + end, { force: true });
  copyFileSync(saved, file);
}
