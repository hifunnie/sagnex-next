import { findProblems } from "@sagnex/domain";
import type { Storage } from "../storage/database.ts";
import { writeSettings } from "../storage/settings-store.ts";
import { inTransaction } from "../storage/transaction.ts";
import { isEmpty, replaceWorkspace } from "../storage/workspace-store.ts";
import { compare, type Report } from "./compare.ts";
import { convert, type DueMove, planDueMoves } from "./convert.ts";
import { readTaskflow } from "./taskflow-source.ts";

export interface ImportResult {
  report: Report;
  moves: DueMove[];
  /** 原来有数据时，备份文件的位置 */
  backup: string | null;
}

/** 复制 taskflow 的数据，写完马上逐项核对。有任何不一致就全部取消，新版保持原样。 */
export function importTaskflow(storage: Storage, file: string, replace = false): ImportResult {
  const { db } = storage;
  if (!isEmpty(db) && !replace) throw new Error("新版里已经有数据。确定要替换时，请加上 --replace，替换前会自动备份。");
  const old = readTaskflow(file);
  const moves = planDueMoves(old);
  const { workspace, settings } = convert(old, moves);
  const wrong = findProblems(workspace);
  if (wrong.length > 0) throw new Error(`数据前后对不上，没有导入：\n${wrong.join("\n")}`);
  const backup = isEmpty(db) ? null : storage.backUp("before-import");
  const report = inTransaction(db, () => {
    replaceWorkspace(db, workspace);
    writeSettings(db, settings);
    const result = compare(old, db, moves);
    if (result.problems.length > 0) throw new Error(`核对不一致，已全部取消：\n${result.problems.join("\n")}`);
    return result;
  });
  return { report, moves, backup };
}
