import type { Filter } from "../model/filter.ts";
import { PRIORITIES } from "../model/task.ts";
import type { Card, Tag, Workspace } from "../model/workspace.ts";
import { activityByCard, lastActiveAt } from "../rules/activity.ts";
import { dueTasks, earliestDue } from "../rules/due-tasks.ts";
import type { DueState, Ymd } from "../rules/due.ts";
import { createPlacer } from "../rules/place.ts";
import { rowsWhere } from "../rules/rows.ts";
import { linkEnds } from "../rules/soft-links.ts";
import { type Summary, summarizeWorkspace } from "../rules/summary.ts";
import { tagsOf } from "../rules/tags.ts";
import { findCards, type FindOptions } from "./find-cards.ts";
import { type Hit, search } from "./search.ts";

/** 按优先级、最近动过、最早的截止、新建时间（全部-5） */
export const SORTS = ["priority", "active", "due", "created"] as const;
export type Sort = (typeof SORTS)[number];

export interface CardOverview {
  card: Card;
  summary: Summary;
  tags: Tag[];
  /** 没有单独归档的任务流 */
  streams: number;
  /** 包括里面的任务流和任务的 */
  links: number;
  lastActiveAt: string;
  /** 搜到的是卡片里面的内容时才有。搜到的是卡片自己时，本来就看得到 */
  hit: Hit | null;
  overdue: number;
  soon: number;
}

function linkCounts(ws: Workspace): Map<string, number> {
  const placeOf = createPlacer(ws);
  const counts = new Map<string, number>();
  for (const link of ws.softLinks) {
    const ids = new Set(linkEnds(link).flatMap(({ type, id }) => placeOf(type, id)?.card.id ?? []));
    ids.forEach((id) => counts.set(id, (counts.get(id) ?? 0) + 1));
  }
  return counts;
}

const LAST_DAY = "9999-12-31";
const compare = <T>(a: T, b: T) => (a === b ? 0 : a < b ? -1 : 1);

/** 排在前面的是哪一个。一样时，最近动过的在前。 */
function sorter(ws: Workspace, sort: Sort): (a: CardOverview, b: CardOverview) => number {
  const byActive = (a: CardOverview, b: CardOverview) => compare(b.lastActiveAt, a.lastActiveAt) || compare(a.card.id, b.card.id);
  const dueOf = earliestDue(ws);
  const rank = ({ summary: { priority } }: CardOverview) => (priority === null ? PRIORITIES.length : PRIORITIES.indexOf(priority));
  const due = ({ card }: CardOverview) => dueOf.get(card.id) ?? LAST_DAY;
  const first = {
    priority: (a: CardOverview, b: CardOverview) => rank(a) - rank(b),
    active: () => 0,
    due: (a: CardOverview, b: CardOverview) => compare(due(a), due(b)),
    created: (a: CardOverview, b: CardOverview) => compare(b.card.createdAt, a.card.createdAt),
  }[sort];
  return (a, b) => first(a, b) || byActive(a, b);
}

/** 这些卡片在“全部”里显示什么。 */
function describeCards(ws: Workspace, cards: readonly Card[], keyword: string, today: Ymd): CardOverview[] {
  const { cards: summaries } = summarizeWorkspace(ws);
  const times = activityByCard(ws);
  const links = linkCounts(ws);
  const hits = Map.groupBy(search(ws, keyword), (hit) => hit.card.id);
  const due = Map.groupBy(dueTasks(ws, today, Infinity), (row) => row.card.id);
  return cards.map((card) => {
    const dueCount = (state: DueState) => (due.get(card.id) ?? []).filter((row) => row.state === state).length;
    const [hit] = hits.get(card.id) ?? [];
    return {
      card,
      summary: summaries.get(card.id) as Summary,
      tags: tagsOf(ws, card.id),
      streams: rowsWhere(ws.streams, "cardId", card.id).filter((stream) => stream.archivedAt === null).length,
      links: links.get(card.id) ?? 0,
      lastActiveAt: lastActiveAt(card, times.get(card.id)),
      hit: hit && hit.kind !== "card" ? hit : null,
      overdue: dueCount("overdue"),
      soon: dueCount("soon"),
    };
  });
}

/** “全部”页：符合条件的卡片，按选的次序排。 */
export function buildOverview(ws: Workspace, filter: Filter, sort: Sort, options: FindOptions): CardOverview[] {
  return describeCards(ws, findCards(ws, filter, options), filter.keyword, options.today).toSorted(sorter(ws, sort));
}

/** 指定的几张卡片在“全部”里显示什么，不管符不符合筛选（关系图-6）。 */
export function overviewOf(ws: Workspace, ids: readonly string[], today: Ymd): CardOverview[] {
  return describeCards(ws, ws.cards.filter((card) => ids.includes(card.id)), "", today);
}

/** 最近动过的几张卡片，不含已归档的（顶-6）。 */
export function recentCards(ws: Workspace, count: number): Card[] {
  const times = activityByCard(ws);
  const activeAt = (card: Card) => lastActiveAt(card, times.get(card.id));
  return ws.cards
    .filter((card) => card.archivedAt === null)
    .toSorted((a, b) => compare(activeAt(b), activeAt(a)) || compare(a.id, b.id))
    .slice(0, count);
}
