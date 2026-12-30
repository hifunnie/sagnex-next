import type { DatabaseSync } from "node:sqlite";
import { tagKey } from "@sagnex/domain";
import { DROPPED, type DueMove, dueLine } from "./convert.ts";
import type { OldRow, OldTables } from "./taskflow-source.ts";

export interface Report {
  /** 每张表前后各有多少行，逐项比对了多少个值 */
  tables: { table: string; before: number; after: number; values: number }[];
  /** 不再保存的几项，都确认过能算出同样的结果 */
  dropped: number;
  problems: string[];
}

const KEYS: Readonly<Record<string, readonly string[]>> = { hard_links: ["fromTaskId", "toTaskId"], card_tags: ["cardId", "tagId"] };
const keyOf = (table: string, row: OldRow) => (KEYS[table] ?? ["id"]).map((column) => String(row[column])).join(" ");

/** 不再保存的一项，用旧数据里的其他内容算一遍，应当和原来存的一样。 */
function derived(old: OldTables): (table: string, column: string, row: OldRow) => unknown {
  const cardOfStream = new Map((old["streams"] ?? []).map((row) => [row["id"], row["cardId"]]));
  const cardOfTask = new Map((old["tasks"] ?? []).map((row) => [row["id"], cardOfStream.get(row["streamId"] ?? null)]));
  const cardOf = (type: unknown, id: OldRow[string]) => (type === "card" ? id : (type === "stream" ? cardOfStream : cardOfTask).get(id));
  return (table, column, row) => {
    if (column === "cardIdAtTime") return cardOfTask.get(row["taskId"] ?? null);
    if (column === "cardIdAtWrite") return cardOf(row["targetType"], row["targetId"] ?? null);
    if (column === "normalizedKey") return tagKey(String(row["name"]));
    return table === "status_events" && column === "createdAt" ? row["occurredAt"] : undefined;
  };
}

/** 这一项应当变成什么。只有截止日期涉及的卡片说明和任务日期会变。 */
function expected(table: string, column: string, row: OldRow, moves: readonly DueMove[]): unknown {
  const move = moves.find(({ cardId, taskId }) => row["id"] === (taskId ?? cardId));
  if (move && table === "tasks" && column === "dueAt") return move.due;
  if (move && !move.taskId && table === "cards" && column === "description") {
    return row["description"] ? `${String(row["description"])}\n${dueLine(move.due)}` : dueLine(move.due);
  }
  return row[column];
}

interface RowCheck {
  table: string;
  row: OldRow;
  now: OldRow;
  moves: readonly DueMove[];
  derive: ReturnType<typeof derived>;
}

/** 比对一行里的每一项。 */
function compareRow({ table, row, now, moves, derive }: RowCheck): { values: number; dropped: number; wrong: string[] } {
  const columns = Object.keys(row).filter((column) => table !== "cards" || column !== "dueAt");
  const isDropped = (column: string) => DROPPED[table]?.includes(column) ?? false;
  const fits = (column: string) =>
    isDropped(column) ? row[column] === derive(table, column, row) : now[column] === expected(table, column, row, moves);
  const dropped = columns.filter(isDropped).length;
  return { values: columns.length - dropped, dropped, wrong: columns.filter((column) => !fits(column)) };
}

/** 直接读两边数据库里的每一项来比对，不经过转换用的代码。 */
export function compare(old: OldTables, db: DatabaseSync, moves: readonly DueMove[]): Report {
  const report: Report = { tables: [], dropped: 0, problems: [] };
  const derive = derived(old);
  for (const [table, before] of Object.entries(old).filter(([name]) => name !== "settings")) {
    const after = new Map(db.prepare(`SELECT * FROM ${table}`).all().map((row) => [keyOf(table, row), row]));
    let values = 0;
    if (after.size !== before.length) report.problems.push(`${table} 的数量不同：${before.length} 和 ${after.size}`);
    for (const row of before) {
      const key = keyOf(table, row);
      const now = after.get(key);
      if (!now) {
        report.problems.push(`${table} 少了 ${key}`);
        continue;
      }
      const result = compareRow({ table, row, now, moves, derive });
      values += result.values;
      report.dropped += result.dropped;
      report.problems.push(...result.wrong.map((column) => `${table} ${key} 的 ${column} 不一致`));
    }
    report.tables.push({ table, before: before.length, after: after.size, values });
  }
  const lost = (old["cards"] ?? []).filter((row) => row["dueAt"] !== null && !moves.some(({ cardId, due }) => cardId === row["id"] && due === row["dueAt"]));
  report.problems.push(...lost.map((row) => `卡片“${String(row["title"])}”的截止日期没有去处`));
  return report;
}
