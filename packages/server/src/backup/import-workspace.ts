import { isDeepStrictEqual } from "node:util";
import type { Settings, Workspace } from "@sagnex/domain";
import type { Storage } from "../storage/database.ts";
import { writeSettings } from "../storage/settings-store.ts";
import { inTransaction } from "../storage/transaction.ts";
import { isEmpty, readWorkspace, replaceWorkspace } from "../storage/workspace-store.ts";

type Rows = Workspace[keyof Workspace];

/** 不管先后，内容相同就算相同。 */
const sorted = (rows: Rows) => rows.map((row) => JSON.stringify(Object.entries(row).toSorted())).toSorted();

function assertSame(expected: Workspace, actual: Workspace): void {
  for (const name of Object.keys(expected) as (keyof Workspace)[]) {
    if (!isDeepStrictEqual(sorted(expected[name]), sorted(actual[name]))) {
      throw new Error(`写入后核对不一致：${name}。已取消导入，原来的数据没有改动。`);
    }
  }
}

/**
 * 用导入的数据替换现有数据，写完立刻读出来逐条核对，不一致就全部撤销。
 * 原来有数据时先备份，返回备份文件的位置。
 */
export function importWorkspace(
  { db, backUp }: Pick<Storage, "db" | "backUp">,
  workspace: Workspace,
  settings: Settings | null = null,
): string | null {
  const backup = isEmpty(db) ? null : backUp("before-import");
  inTransaction(db, () => {
    replaceWorkspace(db, workspace);
    if (settings) writeSettings(db, settings);
    assertSame(workspace, readWorkspace(db));
  });
  return backup;
}
