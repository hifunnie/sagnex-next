import type { TaskStatus } from "../model/task.ts";
import type { Workspace } from "../model/workspace.ts";
import { createPlacer, type Place } from "../rules/place.ts";

/** 一件发生过的事：改了状态，或写了备注。 */
export interface PastNews {
  at: string;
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
    .flatMap(({ place, ...rest }) => (place ? [{ ...rest, place }] : []))
    .toSorted((a, b) => (a.at === b.at ? 0 : a.at < b.at ? -1 : 1));
}
