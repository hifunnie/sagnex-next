import type { DatabaseSync } from "node:sqlite";
import type { Migration } from "./migrations.ts";
import { inTransaction } from "./transaction.ts";

export function schemaVersion(db: DatabaseSync): number {
  return Number(db.prepare("PRAGMA user_version").get()?.["user_version"]);
}

/**
 * 把数据库升级到最新版，返回是否有改动。
 * 所有步骤放在一次事务里：任何一步失败，数据库都保持升级前的样子。
 */
export function migrate(db: DatabaseSync, migrations: readonly Migration[], backUp: (version: number) => void): boolean {
  const current = schemaVersion(db);
  if (current > migrations.length) {
    throw new Error(`数据库是第 ${current} 版，这个程序只认识到第 ${migrations.length} 版，请使用更新的程序。`);
  }
  if (current === migrations.length) return false;
  if (current > 0) backUp(current);

  // 改表结构时要先关掉关联检查，提交前再统一检查一次。
  db.exec("PRAGMA foreign_keys = OFF");
  try {
    inTransaction(db, () => {
      migrations.slice(current).forEach(({ name, up }, index) => {
        try {
          up(db);
        } catch (cause) {
          throw new Error(`升级到第 ${current + index + 1} 版（${name}）失败，数据没有改动。`, { cause });
        }
      });
      if (db.prepare("PRAGMA foreign_key_check").all().length > 0) {
        throw new Error("升级后数据之间的关联不完整，已取消升级，数据没有改动。");
      }
      db.exec(`PRAGMA user_version = ${migrations.length}`);
    });
  } finally {
    db.exec("PRAGMA foreign_keys = ON");
  }
  return true;
}
