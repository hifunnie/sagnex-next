import { NO_FILTER } from "../model/filter.ts";
import type { Stream, Task, Workspace } from "../model/workspace.ts";
import { addDays, localDay, type Ymd } from "../rules/due.ts";
import { placeOf } from "../rules/place.ts";
import { Refusal } from "../rules/refusal.ts";
import { softLinksOf, type Target, titleOf } from "../rules/soft-links.ts";
import { summarizeWorkspace } from "../rules/summary.ts";
import { tagKey } from "../rules/tag-name.ts";
import { tagsOf } from "../rules/tags.ts";
import { buildCardDetail } from "../views/card-detail.ts";
import { findCards } from "../views/find-cards.ts";
import { pastNews } from "../views/past-news.ts";
import { search } from "../views/search.ts";
import { lastEvents } from "./today.ts";
import type { AgentInput } from "./tools.ts";

const MAX_HITS = 30;
const MAX_NEWS = 100;
const RECENT_DAYS = 7;

/** 接口-5：全部卡片。 */
export function listCards(ws: Workspace, { statuses, tags, archived }: AgentInput<"list_cards">, today: Ymd) {
  const tagIds = tags.map((name) => {
    const tag = ws.tags.find((row) => tagKey(row.name) === tagKey(name));
    if (!tag) throw new Refusal(`没有“${name}”这个标签。现有的标签：${ws.tags.map((row) => row.name).join("、") || "一个都没有"}`);
    return tag.id;
  });
  const { cards: summaries } = summarizeWorkspace(ws);
  return findCards(ws, { ...NO_FILTER, statuses, tagIds, archived }, { today, dueDays: 0 }).map((card) => {
    const summary = summaries.get(card.id);
    return { id: card.id, title: card.title, status: summary?.status, progress: `${summary?.done}/${summary?.total}`, tags: tagsOf(ws, card.id).map((tag) => tag.name) };
  });
}

/** 接口-6：搜索。 */
export function searchFor(ws: Workspace, { query }: AgentInput<"search">) {
  const hits = search(ws, query);
  return {
    total: hits.length,
    hits: hits.slice(0, MAX_HITS).map(({ kind, text, card, target, owner, archived }) => ({
      kind,
      text,
      ...(kind === "note" ? { on: owner } : {}),
      type: target.type,
      id: target.id,
      card: card.title,
      cardId: card.id,
      ...(archived ? { archived } : {}),
    })),
  };
}

/** 一项内容上的备注和关联。 */
function attached(ws: Workspace, target: Target) {
  const notes = ws.notes
    .filter((note) => note.targetType === target.type && note.targetId === target.id)
    .toSorted((a, b) => (a.createdAt < b.createdAt ? -1 : 1))
    .map((note) => ({ day: localDay(new Date(note.createdAt)), content: note.content }));
  const related = softLinksOf(ws, target).map((item) => ({ ...item.target, title: titleOf(item.place), card: item.place.card.title, reason: item.link.description }));
  return { ...(notes.length > 0 ? { notes } : {}), ...(related.length > 0 ? { related } : {}) };
}

/** 接口-7：卡片详情。 */
export function lookAtCard(ws: Workspace, cardId: string) {
  const detail = buildCardDetail(ws, cardId);
  if (!detail) throw new Refusal("这张卡片已经不在了。");
  const { card, summary, tags, streams, finished, archived } = detail;
  const events = lastEvents(ws);
  /** 有说明的先后：接在谁后面，为什么。都没有说明时不写这一项。 */
  const reasonsOf = (before: Workspace["hardLinks"]) => {
    const told = before.flatMap(({ fromTaskId, description }) => (description ? [{ after: fromTaskId, reason: description }] : []));
    return told.length > 0 ? { afterReasons: told } : {};
  };
  const task = (row: Task, links: Workspace["hardLinks"]) => ({
    id: row.id,
    rev: row.rev,
    title: row.title,
    description: row.description,
    status: row.status,
    reason: events.get(row.id)?.desc ?? null,
    priority: row.priority,
    dueAt: row.dueAt,
    after: links.filter((link) => link.toTaskId === row.id).map((link) => link.fromTaskId),
    ...reasonsOf(links.filter((link) => link.toTaskId === row.id)),
    ...attached(ws, { type: "task", id: row.id }),
  });
  const about = ({ id, rev, title, description, archivedAt }: Stream) => ({ id, rev, title, description, ...(archivedAt ? { archived: true } : {}) });
  return {
    id: card.id,
    rev: card.rev,
    title: card.title,
    description: card.description,
    ...(card.archivedAt ? { archived: true } : {}),
    status: summary.status,
    progress: `${summary.done}/${summary.total}`,
    tags: tags.map((tag) => tag.name),
    ...attached(ws, { type: "card", id: card.id }),
    streams: [...streams, ...finished, ...archived].map(({ stream, tasks, links }) => ({
      ...about(stream),
      ...attached(ws, { type: "stream", id: stream.id }),
      tasks: tasks.map((row) => task(row, links)),
    })),
  };
}

/** 做完一步后，改的那一项现在的样子。任务和任务流从所在的卡片里取出来，写法和卡片详情一样。 */
export function lookAtItem(ws: Workspace, { type, id }: Target): object {
  const place = placeOf(ws, type, id);
  if (!place) throw new Refusal("这一项已经不在了。");
  const whole = lookAtCard(ws, place.card.id);
  if (type === "card") return whole;
  const stream = whole.streams.find((row) => row.id === place.stream?.id);
  return { cardId: whole.id, card: whole.title, ...(type === "stream" ? stream : stream?.tasks.find((row) => row.id === id)) };
}

const timeOf = (at: string) => new Date(at).toTimeString().slice(0, 5);

/** 接口-8：一段日期里发生过的事。 */
export function lookBack(ws: Workspace, { from, to }: AgentInput<"get_history">, today: Ymd) {
  const last = to ?? today;
  const first = from ?? addDays(last, -RECENT_DAYS);
  if (first > last) throw new Refusal("开始的日期不能晚于结束的日期。");
  const news = pastNews(ws).filter(({ day }) => day >= first && day <= last);
  return {
    from: first,
    to: last,
    total: news.length,
    items: news.slice(-MAX_NEWS).map(({ day, at, place, status, text }) => ({
      at: `${day} ${timeOf(at)}`,
      card: place.card.title,
      ...(place.task || place.stream ? { on: titleOf(place) } : {}),
      ...(status ? { status, reason: text } : { note: text }),
    })),
  };
}
