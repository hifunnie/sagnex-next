import type { TaskStatus } from "../model/task.ts";
import type { Note, StatusEvent, Workspace } from "../model/workspace.ts";
import { localDay, type Ymd } from "../rules/due.ts";
import { eventsOf, notesOf } from "./task-details.ts";

/*
 * “过去”按现在的结构回看：卡片、任务和先后用现在的，状态和备注用当时的（过去-4）。
 * at 都是 UTC 时刻，只看不晚于它的记录。
 */

export const PAST_RANGES = ["month", "quarter", "year", "all"] as const;
export type PastRange = (typeof PAST_RANGES)[number];

const QUARTER_MONTHS = 3;

/** 往前数几个月的同一天。那个月没有这一天时，用月底。 */
function monthsBefore(day: Ymd, months: number): Ymd {
  const [year = 0, month = 0, date = 0] = day.split("-").map(Number);
  const lastDate = new Date(Date.UTC(year, month - months, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1 - months, Math.min(date, lastDate))).toISOString().slice(0, 10);
}

/** 补-3：一段时间从哪天开始。earliest 是最早有记录的一天，更早的空白不放。 */
export function rangeStart(range: PastRange, today: Ymd, earliest: Ymd): Ymd {
  const starts = { month: `${today.slice(0, 7)}-01`, quarter: monthsBefore(today, QUARTER_MONTHS), year: `${today.slice(0, 4)}-01-01`, all: earliest };
  const start = starts[range] > earliest ? starts[range] : earliest;
  return start < today ? start : today;
}

/** 画面会变化的全部时刻，从早到晚，不重复。 */
export function pastTimes({ cards, tasks, statusEvents, softLinks, notes }: Workspace): string[] {
  const made = [cards, tasks, softLinks, notes].flatMap((rows) => rows.map((row) => row.createdAt));
  const archived = cards.flatMap((card) => card.archivedAt ?? []);
  return [...new Set([...made, ...archived, ...statusEvents.map((event) => event.occurredAt)])].toSorted();
}

/** null 表示那时还没有这个任务。 */
export type PastStatus = TaskStatus | null;

export interface PastScene {
  status: ReadonlyMap<string, PastStatus>;
  /** 当天写过备注的任务 */
  noted: ReadonlySet<string>;
  /** 当时已经有的软关联 */
  links: ReadonlySet<string>;
  /** 当时已经归档的卡片 */
  archived: ReadonlySet<string>;
}

const statusAt = (events: readonly StatusEvent[], createdAt: string, at: string): PastStatus =>
  events.find((event) => event.occurredAt <= at)?.toStatus ?? (createdAt <= at ? "todo" : null);

/** 某个时刻的样子。 */
export function pastScene(ws: Workspace, at: string): PastScene {
  const day = localDay(new Date(at));
  const byTask = Map.groupBy(ws.statusEvents.toSorted((a, b) => b.seq - a.seq), (event) => event.taskId);
  const idsUntil = (rows: readonly { id: string; time: string | null }[]) => new Set(rows.filter(({ time }) => time !== null && time <= at).map(({ id }) => id));
  return {
    status: new Map(ws.tasks.map((task) => [task.id, statusAt(byTask.get(task.id) ?? [], task.createdAt, at)])),
    noted: new Set(
      ws.notes
        .filter((note) => note.targetType === "task" && note.createdAt <= at && localDay(new Date(note.createdAt)) === day)
        .map((note) => note.targetId),
    ),
    links: idsUntil(ws.softLinks.map((link) => ({ id: link.id, time: link.createdAt }))),
    archived: idsUntil(ws.cards.map((card) => ({ id: card.id, time: card.archivedAt }))),
  };
}

export interface PastTally extends Record<TaskStatus, number> {
  /** 当时已经有的任务一共几个 */
  total: number;
}

export function tallyOf(scene: PastScene, taskIds: Iterable<string>): PastTally {
  const tally = { todo: 0, in_progress: 0, paused: 0, done: 0, total: 0 };
  for (const id of taskIds) {
    const status = scene.status.get(id);
    if (!status) continue;
    tally[status] += 1;
    tally.total += 1;
  }
  return tally;
}

/** 过去-10：截至当时的状态变化和备注，新的在前。后来才改过的备注，不写“已修改”。 */
export function taskUntil(ws: Workspace, taskId: string, at: string): { events: StatusEvent[]; notes: Note[] } {
  return {
    events: eventsOf(ws, taskId).filter((event) => event.occurredAt <= at),
    notes: notesOf(ws, "task", taskId)
      .filter((note) => note.createdAt <= at)
      .map((note) => (note.updatedAt && note.updatedAt > at ? { ...note, updatedAt: null } : note)),
  };
}
