import { type CheckedInput, type CommandName, type Place, placeOf, Refusal, type Scope, type Workspace } from "@sagnex/domain";

export interface CommandContext {
  /** 当前时刻，UTC */
  now: string;
  newId: () => string;
}

export interface CommandResult {
  /** 改好的数据。没改的行保持原来的对象，程序据此找出变化，用来写入和撤销 */
  workspace: Workspace;
}

/**
 * 执行一种操作：先判断规则，不允许时抛出 Refusal；再返回改好的数据。
 * 只做计算，不碰数据库。检查内容格式、写入、撤销都由 index.ts 统一处理。
 */
export type RunCommand<N extends CommandName> = (
  workspace: Workspace,
  input: CheckedInput<N>,
  context: CommandContext,
) => CommandResult;

/** 找到要修改的内容。已经不在或已归档时不能改。 */
export function openPlace(workspace: Workspace, type: Scope, id: string): Place {
  const place = placeOf(workspace, type, id);
  if (!place) throw new Refusal("要修改的内容已经不在了。");
  if (place.archived) throw new Refusal("已归档的内容不能修改，请先恢复。");
  return place;
}

/** 替换其中一行。 */
export function replaceRow<T extends { id: string }>(rows: T[], next: T): T[] {
  return rows.map((row) => (row.id === next.id ? next : row));
}

export const CHANGED_ELSEWHERE = "这里刚刚在别处改过了，请看过最新内容再改。";

/** 改一行里的几项。没有变化时返回原来的行；提交前已经在别处改过时拒绝。 */
export function updateRow<T extends { rev: number }>(row: T, from: Partial<T>, to: Partial<T>): T {
  const next = Object.fromEntries(
    Object.entries(to).map(([field, value]) => [field, typeof value === "string" ? value.trim() || null : value]),
  ) as Partial<T>;
  const fields = Object.keys(next) as (keyof T)[];
  if (fields.every((field) => row[field] === next[field])) return row;
  // 只比较这次要改的几项，所以两处同时改不同的内容互不影响。
  if (fields.some((field) => row[field] !== from[field])) throw new Refusal(CHANGED_ELSEWHERE);
  return { ...row, ...next, rev: row.rev + 1 };
}

/** 同上，并记下修改时间。 */
export function updateDated<T extends { rev: number; updatedAt: string }>(row: T, from: object, to: object, now: string): T {
  const next = updateRow(row, from as Partial<T>, to as Partial<T>);
  return next === row ? row : { ...next, updatedAt: now };
}
