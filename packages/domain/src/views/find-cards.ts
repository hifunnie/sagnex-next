import type { Filter } from "../model/filter.ts";
import type { Card, Workspace } from "../model/workspace.ts";
import { daysBetween, type Ymd } from "../rules/due.ts";
import { earliestDue } from "../rules/due-tasks.ts";
import { summarizeWorkspace } from "../rules/summary.ts";
import { search } from "./search.ts";

export interface FindOptions {
  today: Ymd;
  /** “快到期的”看几天，来自偏好设置 */
  dueDays: number;
}

function dueFits(due: Ymd | undefined, wanted: Filter["due"], { today, dueDays }: FindOptions): boolean {
  if (wanted === null) return true;
  if (wanted === "none" || due === undefined) return wanted === "none" && due === undefined;
  const days = daysBetween(today, due);
  // “快到期的”和截止提醒一样，也包括已经逾期的。
  return wanted === "overdue" ? days < 0 : days <= dueDays;
}

const oneOf = <T>(wanted: readonly T[], value: T | null) => wanted.length === 0 || (value !== null && wanted.includes(value));

/** 符合条件的卡片。同一类里满足一个就行，不同类要都满足。已删除的标签仍算条件，不悄悄放宽。 */
export function findCards(ws: Workspace, filter: Filter, options: FindOptions): Card[] {
  const { cards: summaries } = summarizeWorkspace(ws);
  const dueOf = earliestDue(ws);
  const tagged = new Set(ws.cardTags.filter((row) => filter.tagIds.includes(row.tagId)).map((row) => row.cardId));
  const hits = filter.keyword.trim() ? new Set(search(ws, filter.keyword).map((hit) => hit.card.id)) : null;
  return ws.cards.filter((card) => {
    const summary = summaries.get(card.id);
    return [
      (card.archivedAt !== null) === filter.archived,
      oneOf(filter.statuses, summary?.status ?? "empty"),
      oneOf(filter.priorities, summary?.priority ?? null),
      filter.tagIds.length === 0 || tagged.has(card.id),
      dueFits(dueOf.get(card.id), filter.due, options),
      hits?.has(card.id) ?? true,
    ].every(Boolean);
  });
}

/** 最早截止的在前，没有日期的在最后（算-6）。 */
export function sortByDue(ws: Workspace, cards: readonly Card[]): Card[] {
  const dueOf = earliestDue(ws);
  const LAST = "9999-12-31";
  return cards.toSorted((a, b) => (dueOf.get(a.id) ?? LAST).localeCompare(dueOf.get(b.id) ?? LAST));
}

/** “聚焦”里的卡片：没归档，并且有进行中或已暂停的任务（聚焦-1、归档-5）。 */
export function focusedCards(ws: Workspace): Card[] {
  const { cards } = summarizeWorkspace(ws);
  return ws.cards.filter((card) => card.archivedAt === null && ["in_progress", "paused"].includes(cards.get(card.id)?.status ?? ""));
}
