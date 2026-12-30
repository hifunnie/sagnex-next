import type { Card, Task, Workspace } from "../model/workspace.ts";
import { daysBetween, dueState, type DueState, type Ymd } from "./due.ts";
import { createPlacer } from "./place.ts";

type Rows = Pick<Workspace, "cards" | "streams" | "tasks">;

export interface DueTask {
  task: Task;
  card: Card;
  due: Ymd;
  state: DueState;
}

/** 有截止日期、还没做完、没有归档的任务，日期早的在前（算-5）。 */
function openDueTasks(ws: Rows, today: Ymd): DueTask[] {
  const placeOf = createPlacer(ws);
  return ws.tasks
    .flatMap((task) => {
      const place = placeOf("task", task.id);
      if (!place || place.archived || task.dueAt === null || task.status === "done") return [];
      return [{ task, card: place.card, due: task.dueAt, state: dueState(task.dueAt, today) }];
    })
    .toSorted((a, b) => (a.due === b.due ? (a.task.id < b.task.id ? -1 : 1) : a.due < b.due ? -1 : 1));
}

/** 截止提醒：已逾期的，以及 days 天内到期的。 */
export function dueTasks(ws: Rows, today: Ymd, days: number): DueTask[] {
  return openDueTasks(ws, today).filter(({ due }) => daysBetween(today, due) <= days);
}

/** 每张卡片里没做完的任务最早哪天截止，只用来查找和排序（算-6）。没有日期的不在里面。 */
export function earliestDue(ws: Rows): Map<string, Ymd> {
  const dueOf = new Map<string, Ymd>();
  // 查找已归档的卡片时也要用，所以这里只排除单独归档的任务流。
  const cardOf = new Map(ws.streams.filter((row) => row.archivedAt === null).map((row) => [row.id, row.cardId]));
  for (const { streamId, dueAt, status } of ws.tasks) {
    const cardId = cardOf.get(streamId);
    if (!cardId || dueAt === null || status === "done") continue;
    const known = dueOf.get(cardId);
    if (known === undefined || dueAt < known) dueOf.set(cardId, dueAt);
  }
  return dueOf;
}
