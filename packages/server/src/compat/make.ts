import crypto from "node:crypto";
import { writeFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import path from "node:path";
import { exportBackup } from "../backup/restore.ts";
import { createCommands } from "../commands/index.ts";
import { openStorage } from "../storage/database.ts";
import { schemaVersion } from "../storage/migrate.ts";
import { readSettings } from "../storage/settings-store.ts";
import { readWorkspace } from "../storage/workspace-store.ts";
import { diceOf } from "./dice.ts";
import { takeStep } from "./steps.ts";

/** 造数据（部署-29）：node make.ts 空文件夹 编号 */
const STEPS = 1000;
const FIRST_DAY = Date.UTC(2026, 0, 1);
const PAUSE_MS = 3_600_000;

const [folder = "", seed = "1"] = process.argv.slice(2);
if (!folder) throw new Error("要写造在哪个文件夹里。");

// 程序自己起的编号和用的时间也固定下来，同一个编号才能造出完全一样的。
const own = diceOf(-Number(seed) - 1);
crypto.randomUUID = own.id;
syncBuiltinESMExports();
let clock = FIRST_DAY;
Date.now = () => (clock += PAUSE_MS);

const storage = openStorage(folder);
const { execute } = createCommands(storage.db);
const dice = diceOf(Number(seed));
const done: Record<string, number> = {};
for (let left = STEPS; left > 0; left -= 1) {
  const step = takeStep(storage.db, execute, dice);
  if (step) done[step.name] = (done[step.name] ?? 0) + 1;
}
const read = { structure: schemaVersion(storage.db), workspace: readWorkspace(storage.db), settings: readSettings(storage.db), done };
writeFileSync(path.join(folder, "read.json"), JSON.stringify(read));
writeFileSync(path.join(folder, "backup.json"), exportBackup(storage));
storage.db.close();
