import type { TaskStatus } from "../model/task.ts";
import type { Workspace } from "../model/workspace.ts";
import { localDay, type Ymd } from "../rules/due.ts";
import { createPlacer, type Place } from "../rules/place.ts";

/** 一件发生过的事：改了状态，或写了备注。 */
export interface PastNews {
  at: string;
  /** 在这台电脑上是哪一天 */
  day: Ymd;
  place: Place;
  /** 改成了什么状态，写备注时为 null */
  status: TaskStatus | null;
  /** 原因或备注内容 */
  text: string | null;
}

/** 全部发生过的事，从早到晚，包括已归档的（归档-5）。备注按写下的时间算（备注-2）。 */
export function pastNews(ws: Workspace): PastNews[] {
  const placeOf = createPlacer(ws);
  const events = ws.statusEvents.map((row) => ({ at: row.occurredAt, place: placeOf("task", row.taskId), status: row.toStatus, text: row.desc }));
  const notes = ws.notes.map((row) => ({ at: row.createdAt, place: placeOf(row.targetType, row.targetId), status: null, text: row.content }));
  return [...events, ...notes]
    .flatMap(({ place, ...rest }) => (place ? [{ ...rest, day: localDay(new Date(rest.at)), place }] : []))
    .toSorted((a, b) => (a.at === b.at ? 0 : a.at < b.at ? -1 : 1));
}

export interface PastCaption {
  main: PastNews;
  /** 当天到这一刻为止一共几件 */
  count: number;
}

const WEIGHT: Record<TaskStatus, number> = { done: 0, in_progress: 1, paused: 1, todo: 1 };
const NOTE_WEIGHT = 2;
const weightOf = ({ status }: PastNews) => (status ? WEIGHT[status] : NOTE_WEIGHT);

/** 过去-8：到这一刻为止，当天最重要的一件事。一样重要时说最近的。 */
export function captionAt(news: readonly PastNews[], at: string): PastCaption | null {
  const day = localDay(new Date(at));
  const today = news.filter((row) => row.day === day && row.at <= at).toReversed();
  const [main] = today.toSorted((a, b) => weightOf(a) - weightOf(b));
  return main ? { main, count: today.length } : null;
}

/** 过去-7：哪些天有完成或暂停。两样都有时算完成。 */
export function pastMarks(news: readonly PastNews[], from: Ymd): Map<Ymd, "done" | "paused"> {
  const marks = new Map<Ymd, "done" | "paused">();
  for (const { day, status } of news) {
    if (day < from || (status !== "done" && status !== "paused")) continue;
    if (marks.get(day) !== "done") marks.set(day, status);
  }
  return marks;
}
