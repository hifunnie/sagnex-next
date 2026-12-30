import { type Filter, NO_FILTER } from "../model/filter.ts";
import type { SavedFilter } from "../model/workspace.ts";

/** 现成的选择（全部-2），第一个是默认的。 */
export const PRESETS: readonly { name: string; filter: Filter }[] = [
  { name: "全部未完成", filter: { ...NO_FILTER, statuses: ["in_progress", "paused", "todo", "empty"] } },
  { name: "正在进行", filter: { ...NO_FILTER, statuses: ["in_progress"] } },
  { name: "已暂停", filter: { ...NO_FILTER, statuses: ["paused"] } },
  { name: "快到期的", filter: { ...NO_FILTER, due: "soon" } },
  { name: "全部卡片", filter: NO_FILTER },
  { name: "已归档", filter: { ...NO_FILTER, archived: true } },
];

const keyOf = ({ statuses, priorities, tagIds, due, archived }: Filter) =>
  JSON.stringify([statuses.toSorted(), priorities.toSorted(), tagIds.toSorted(), due, archived]);

/** 条件是不是一样，不管选的先后。搜索的文字不算在内。 */
export const sameFilter = (a: Filter, b: Filter): boolean => keyOf(a) === keyOf(b);

/** 正在用哪一组现成的或保存过的条件。都不是时为 null。 */
export function filterName(filter: Filter, saved: readonly Pick<SavedFilter, "name" | "filter">[]): string | null {
  return [...PRESETS, ...saved].find((row) => sameFilter(row.filter, filter))?.name ?? null;
}
