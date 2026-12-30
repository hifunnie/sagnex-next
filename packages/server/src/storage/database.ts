import { chmodSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { migrate } from "./migrate.ts";
import { type Migration, MIGRATIONS } from "./migrations.ts";
import { stampOf, timeOf } from "./stamp.ts";

const BUSY_TIMEOUT_MS = 5000;
const OWNER_ONLY_FILE = 0o600;
const OWNER_ONLY_FOLDER = 0o700;

export interface Storage {
  db: DatabaseSync;
  /** 复制一份完整的数据库，返回备份文件的位置 */
  backUp: (reason: string) => string;
  /** 把文字存进备份文件夹，返回文件的位置 */
  saveFile: (name: string, text: string, now?: Date) => string;
  /** 用 saveFile 以这个名称存过的文件，早的在前 */
  savedFiles: (name: string) => SavedFile[];
}

export interface SavedFile {
  /** 文件名 */
  file: string;
  savedAt: Date;
  bytes: number;
  read: () => string;
  remove: () => void;
}

/** 打开数据库；需要时先备份再升级。 */
export function openStorage(folder: string, migrations: readonly Migration[] = MIGRATIONS): Storage {
  const backups = path.join(folder, "backups");
  mkdirSync(backups, { recursive: true, mode: OWNER_ONLY_FOLDER });
  chmodSync(folder, OWNER_ONLY_FOLDER);

  const file = path.join(folder, "sagnex.sqlite");
  const db = new DatabaseSync(file, { timeout: BUSY_TIMEOUT_MS });
  const pathFor = (name: string, now = new Date()) => path.join(backups, `${stampOf(now)}-${name}`);
  const saveFile = (name: string, text: string, now?: Date) => {
    const target = pathFor(name, now);
    writeFileSync(target, text, { mode: OWNER_ONLY_FILE, flag: "wx" });
    return target;
  };
  const savedFiles = (name: string) =>
    readdirSync(backups)
      .filter((file) => file.endsWith(`Z-${name}`))
      .toSorted()
      .map((file) => ({
        file,
        savedAt: timeOf(file.slice(0, -name.length - 1)),
        bytes: statSync(path.join(backups, file)).size,
        read: () => readFileSync(path.join(backups, file), "utf8"),
        remove: () => rmSync(path.join(backups, file)),
      }));
  const backUp = (reason: string) => {
    const target = pathFor(`${reason}.sqlite`);
    db.prepare("VACUUM INTO ?").run(target);
    chmodSync(target, OWNER_ONLY_FILE);
    return target;
  };

  try {
    chmodSync(file, OWNER_ONLY_FILE);
    migrate(db, migrations, (version) => backUp(`before-upgrade-from-v${version}`));
    db.exec("PRAGMA journal_mode = WAL");
  } catch (error) {
    db.close();
    throw error;
  }
  return { db, backUp, saveFile, savedFiles };
}
