import { deepStrictEqual } from "node:assert";
import { readFileSync } from "node:fs";
import path from "node:path";
import { findProblems, type Settings } from "@sagnex/domain";
import { readBackup } from "../backup/backup-file.ts";
import { createCommands } from "../commands/index.ts";
import { openStorage, type Storage } from "../storage/database.ts";
import { readSettings } from "../storage/settings-store.ts";
import { readWorkspace } from "../storage/workspace-store.ts";
import { expectedFrom, type OldWorkspace } from "./changes.ts";
import { type Dice, diceOf } from "./dice.ts";
import { takeStep } from "./steps.ts";

const STEPS = 150;
const MOST_SHOWN = 1500;
/** 和造数据时掷的错开，不然新建的编号会和已有的重复。 */
const APART = 1_000_000_007;

interface Made {
  structure: number;
  workspace: OldWorkspace;
  settings: Partial<Settings>;
}

function check<T>(what: string, work: () => T): T {
  try {
    return work();
  } catch (error) {
    throw new Error(`${what}：${(error instanceof Error ? error.message : String(error)).slice(0, MOST_SHOWN)}`, { cause: error });
  }
}

/** 旧版有的设置都要在；后来才加的几项用默认值，不算变。 */
function sameSettings(now: Settings, old: Partial<Settings>): void {
  deepStrictEqual({ ...now, ...old }, now);
}

/** 接着随机做几步，每一步都撤销一次，要和做之前一模一样，再重新做别的。 */
function goOn({ db }: Storage, dice: Dice): number {
  const { execute } = createCommands(db);
  const now = () => ({ workspace: readWorkspace(db), settings: readSettings(db) });
  let done = 0;
  for (let left = STEPS; left > 0; left -= 1) {
    const before = now();
    const step = takeStep(db, execute, dice);
    if (!step) continue;
    done += 1;
    if (!step.undo || dice.chance(50)) continue;
    execute("undo", { id: step.undo });
    check(`撤销“${step.name}”后和原来不一样`, () => deepStrictEqual(now(), before));
  }
  return done;
}

/** 验收旧版造的数据（部署-30），会改动 folder 里的。没通过就抛出原因，通过时返回接着做了几步。 */
export function accept(folder: string, seed: number): number {
  const made = JSON.parse(readFileSync(path.join(folder, "read.json"), "utf8")) as Made;
  const expected = expectedFrom(made.workspace, made.structure);
  const storage = check("打不开或升级不了", () => openStorage(folder));
  try {
    const workspace = check("读不出来", () => readWorkspace(storage.db));
    check("内容变了", () => deepStrictEqual(workspace, expected));
    check("设置变了", () => sameSettings(readSettings(storage.db), made.settings));
    check("不符合规则", () => deepStrictEqual(findProblems(workspace), []));
    const backup = check("备份文件读不了", () => readBackup(readFileSync(path.join(folder, "backup.json"), "utf8")));
    check("备份文件的内容变了", () => deepStrictEqual(backup.workspace, expected));
    check("备份文件的设置变了", () => sameSettings(backup.settings, made.settings));
    return check("接着操作时出错了", () => goOn(storage, diceOf(seed + APART)));
  } finally {
    storage.db.close();
  }
}
