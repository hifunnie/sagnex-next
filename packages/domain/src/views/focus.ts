import type { Card, Stream, Tag, Task, Workspace } from "../model/workspace.ts";
import { activityByCard, lastActiveAt } from "../rules/activity.ts";
import { byCreation, sortByOrder } from "../rules/order.ts";
import { rowsWhere } from "../rules/rows.ts";
import { type Summary, summarizeWorkspace } from "../rules/summary.ts";
import { tagsOf } from "../rules/tags.ts";

export interface FocusStream {
  stream: Stream;
  summary: Summary;
  /** 进行中和已暂停的任务，进行中的在前（聚焦-9） */
  tasks: Task[];
}

export interface FocusCardView {
  card: Card;
  summary: Summary;
  tags: Tag[];
  /** 有进行中或已暂停任务的任务流，进行中的在前 */
  streams: FocusStream[];
  lastActiveAt: string;
}

export interface FocusView {
  active: FocusCardView[];
  paused: FocusCardView[];
}

const STATUS_RANK = { in_progress: 0, paused: 1, todo: 2, done: 3, empty: 4 };

/** 卡片上有“高优”标记的排前面。普通和低优没有标记，不分先后。 */
const rush = ({ summary }: Pick<FocusCardView, "summary">) => (summary.priority === "high" ? 0 : 1);

/** 一条任务流里能聚焦的任务，按先后排，进行中的在前。 */
function focusable(ws: Workspace, streamId: string): Task[] {
  const all = rowsWhere(ws.tasks, "streamId", streamId);
  if (!all.some((task) => task.status === "in_progress" || task.status === "paused")) return [];
  const ordered = sortByOrder(all, all.flatMap((task) => rowsWhere(ws.hardLinks, "toTaskId", task.id)));
  return [...ordered.filter((task) => task.status === "in_progress"), ...ordered.filter((task) => task.status === "paused")];
}

/** “聚焦”页：没归档、有进行中或已暂停任务的卡片，按卡片状态分两区，高优的在前，再看最近动过（聚焦-1、聚焦-2）。 */
export function buildFocus(ws: Workspace): FocusView {
  const summaries = summarizeWorkspace(ws);
  const times = activityByCard(ws);
  const summaryOf = (rows: Map<string, Summary>, id: string) => rows.get(id) as Summary;
  const streamsOf = (cardId: string) =>
    rowsWhere(ws.streams, "cardId", cardId)
      .filter((stream) => stream.archivedAt === null)
      .map((stream) => ({ stream, summary: summaryOf(summaries.streams, stream.id), tasks: focusable(ws, stream.id) }))
      .filter(({ tasks }) => tasks.length > 0)
      .toSorted((a, b) => STATUS_RANK[a.summary.status] - STATUS_RANK[b.summary.status] || byCreation(a.stream, b.stream));
  const inStatus = (status: "in_progress" | "paused") =>
    ws.cards
      .filter((card) => card.archivedAt === null && summaryOf(summaries.cards, card.id).status === status)
      .map((card) => ({
        card,
        summary: summaryOf(summaries.cards, card.id),
        tags: tagsOf(ws, card.id),
        streams: streamsOf(card.id),
        lastActiveAt: lastActiveAt(card, times.get(card.id)),
      }))
      .toSorted((a, b) => rush(a) - rush(b) || (a.lastActiveAt === b.lastActiveAt ? byCreation(a.card, b.card) : a.lastActiveAt > b.lastActiveAt ? -1 : 1));
  return { active: inStatus("in_progress"), paused: inStatus("paused") };
}

/** 一个任务紧挨着的前后任务，进行中的在前。 */
export function neighborsOf(ws: Pick<Workspace, "tasks" | "hardLinks">, taskId: string): { before: Task[]; after: Task[] } {
  const pick = (ids: readonly string[]) =>
    ids
      .flatMap((id) => rowsWhere(ws.tasks, "id", id))
      .toSorted((a, b) => STATUS_RANK[a.status] - STATUS_RANK[b.status] || byCreation(a, b));
  return {
    before: pick(rowsWhere(ws.hardLinks, "toTaskId", taskId).map((link) => link.fromTaskId)),
    after: pick(rowsWhere(ws.hardLinks, "fromTaskId", taskId).map((link) => link.toTaskId)),
  };
}
