import type { DatabaseSync, SQLInputValue, SQLOutputValue } from "node:sqlite";
import { isDeepStrictEqual } from "node:util";
import { type Workspace, workspaceSchema } from "@sagnex/domain";

/** 按写入顺序排列：被引用的在前。key 决定读出时的顺序。 */
const TABLES: readonly { rows: keyof Workspace; table: string; key: readonly string[] }[] = [
  { rows: "cards", table: "cards", key: ["id"] },
  { rows: "streams", table: "streams", key: ["id"] },
  { rows: "tasks", table: "tasks", key: ["id"] },
  { rows: "statusEvents", table: "status_events", key: ["id"] },
  { rows: "hardLinks", table: "hard_links", key: ["fromTaskId", "toTaskId"] },
  { rows: "softLinks", table: "soft_links", key: ["id"] },
  { rows: "notes", table: "notes", key: ["id"] },
  { rows: "tags", table: "tags", key: ["id"] },
  { rows: "cardTags", table: "card_tags", key: ["cardId", "tagId"] },
  { rows: "savedFilters", table: "saved_filters", key: ["id"] },
];

/** 这几列在数据库里存成 JSON 文字。 */
const JSON_COLUMNS = new Set(["filter"]);

function fromDatabase(row: Record<string, SQLOutputValue>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(row).map(([column, value]) => [column, JSON_COLUMNS.has(column) ? JSON.parse(String(value)) : value]),
  );
}

function toDatabase(row: Row): Record<string, SQLInputValue> {
  return Object.fromEntries(
    Object.entries(row).map(([column, value]) => [column, JSON_COLUMNS.has(column) ? JSON.stringify(value) : (value as SQLInputValue)]),
  );
}

/** 读出整个工作区，并按格式定义检查一遍。 */
export function readWorkspace(db: DatabaseSync): Workspace {
  const read = TABLES.map(({ rows, table, key }) => [rows, db.prepare(`SELECT * FROM ${table} ORDER BY ${key.join(", ")}`).all().map(fromDatabase)]);
  return workspaceSchema.parse(Object.fromEntries(read));
}

export function isEmpty(db: DatabaseSync): boolean {
  return TABLES.every(({ table }) => db.prepare(`SELECT 1 FROM ${table} LIMIT 1`).get() === undefined);
}

type Row = Workspace[keyof Workspace][number];

/** 一条数据的变化。before 为 null 是新增，after 为 null 是删除。 */
export interface Change {
  rows: keyof Workspace;
  before: Row | null;
  after: Row | null;
}

const keyOf = (row: Row, key: readonly string[]) => key.map((column) => row[column as keyof Row]).join(" ");

/** 找出两份数据的不同。没改过的行必须是同一个对象，这样比较才快。 */
export function changesBetween(before: Workspace, after: Workspace): Change[] {
  return TABLES.flatMap(({ rows, key }) => {
    if (before[rows] === after[rows]) return [];
    const old = new Map(before[rows].map((row: Row) => [keyOf(row, key), row]));
    const changed = after[rows].flatMap((row: Row): Change[] => {
      const was = old.get(keyOf(row, key)) ?? null;
      old.delete(keyOf(row, key));
      return was === row ? [] : [{ rows, before: was, after: row }];
    });
    return [...changed, ...[...old.values()].map((row) => ({ rows, before: row, after: null }))];
  });
}

/** 把变化反过来，用来撤销。 */
export const reversed = (changes: readonly Change[]): Change[] =>
  changes.map(({ rows, before, after }) => ({ rows, before: after, after: before }));

/** 在内存里算出变化之后的数据，写入前先检查用。 */
export function applyChanges(workspace: Workspace, changes: readonly Change[]): Workspace {
  const entries = TABLES.map(({ rows, key }) => {
    const mine = changes.filter((change) => change.rows === rows);
    const touched = new Set(mine.map(({ before, after }) => keyOf((before ?? after) as Row, key)));
    const kept = workspace[rows].filter((row: Row) => !touched.has(keyOf(row, key)));
    return [rows, [...kept, ...mine.flatMap(({ after }) => after ?? [])]];
  });
  return Object.fromEntries(entries) as Workspace;
}

/**
 * 按变化写入数据库，要在事务里调用。
 * 先删掉全部旧行，再写新行，这样不会和还没来得及改的行重复；引用关系等到提交时一起检查。
 */
export function writeChanges(db: DatabaseSync, changes: readonly Change[]): void {
  db.exec("PRAGMA defer_foreign_keys = ON");
  for (const { rows, table, key } of TABLES) {
    const remove = db.prepare(`DELETE FROM ${table} WHERE ${key.map((column) => `${column} = ?`).join(" AND ")}`);
    for (const { before } of changes.filter((change) => change.rows === rows)) {
      if (before) remove.run(...key.map((column) => String(before[column as keyof Row])));
    }
  }
  for (const { rows, table } of TABLES) {
    for (const { after } of changes.filter((change) => change.rows === rows)) if (after) insertRow(db, table, after);
  }
}

/** 数据现在是不是还停在这些变化之后的样子。 */
export function stillApplied(workspace: Workspace, changes: readonly Change[]): boolean {
  return changes.every(({ rows, before, after }) => {
    const key = TABLES.find((table) => table.rows === rows)?.key ?? [];
    const target = keyOf((after ?? before) as Row, key);
    const now = (workspace[rows] as Row[]).find((row) => keyOf(row, key) === target) ?? null;
    return isDeepStrictEqual(now, after);
  });
}

function insertRow(db: DatabaseSync, table: string, row: Row): void {
  const columns = Object.keys(row);
  const names = columns.map((column) => `"${column}"`).join(", ");
  const values = columns.map((column) => `:${column}`).join(", ");
  db.prepare(`INSERT INTO ${table} (${names}) VALUES (${values})`).run(toDatabase(row));
}

/** 用新数据替换全部旧数据。调用者负责放进事务里。 */
export function replaceWorkspace(db: DatabaseSync, workspace: Workspace): void {
  for (const { table } of TABLES.toReversed()) db.exec(`DELETE FROM ${table}`);
  for (const { rows, table } of TABLES) for (const row of workspace[rows]) insertRow(db, table, row);
}
