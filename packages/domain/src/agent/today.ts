import type { StatusEvent, Task, Workspace } from "../model/workspace.ts";
import { addDays, daysBetween, localDay, type Ymd } from "../rules/due.ts";
import { dueTasks } from "../rules/due-tasks.ts";
import { createPlacer } from "../rules/place.ts";
import { buildFocus, type FocusCardView } from "../views/focus.ts";

/** 进行中但这么多天没动过，算很久没动。 */
const QUIET_DAYS = 7;

/** 每个任务最近一次改状态的记录。 */
export function lastEvents(ws: Pick<Workspace, "statusEvents">): Map<string, StatusEvent> {
  const last = new Map<string, StatusEvent>();
  for (const event of ws.statusEvents) if (event.seq > (last.get(event.taskId)?.seq ?? 0)) last.set(event.taskId, event);
  return last;
}

/** 每个任务最近动过的时刻：改过状态、写过备注，都没有就是新建的时刻。 */
function lastTouched(ws: Workspace, events: ReadonlyMap<string, StatusEvent>): (task: Task) => string {
  const noted = new Map<string, string>();
  for (const { targetId, createdAt } of ws.notes) if (createdAt > (noted.get(targetId) ?? "")) noted.set(targetId, createdAt);
  return (task) => [task.createdAt, events.get(task.id)?.occurredAt ?? "", noted.get(task.id) ?? ""].toSorted().at(-1) as string;
}

/** 接口-4：今日近况。 */
export function buildToday(ws: Workspace, today: Ymd, dueDays: number) {
  const placeOf = createPlacer(ws);
  const events = lastEvents(ws);
  const touched = lastTouched(ws, events);
  const doneIds = new Set(ws.tasks.filter((task) => task.status === "done").map((task) => task.id));
  const blocked = new Set(ws.hardLinks.filter((link) => !doneIds.has(link.fromTaskId)).map((link) => link.toTaskId));
  const open = ws.tasks.filter((task) => placeOf("task", task.id)?.archived === false);

  const startable = Map.groupBy(open.filter((task) => task.status === "todo" && !blocked.has(task.id)), (task) => placeOf("task", task.id)?.card.id);

  const brief = (task: Task) => {
    const place = placeOf("task", task.id);
    return { id: task.id, title: task.title, card: place?.card.title, stream: place?.stream?.title, dueAt: task.dueAt, priority: task.priority };
  };
  /** 已经写在卡片下面的，不再重复卡片名称。 */
  const inside = (task: Task) => ({ ...brief(task), card: undefined });
  const inCard = ({ card, summary, tags, streams }: FocusCardView) => ({
    id: card.id,
    title: card.title,
    tags: tags.map((tag) => tag.name),
    progress: `${summary.done}/${summary.total}`,
    doing: streams.flatMap(({ tasks }) => tasks.filter((task) => task.status === "in_progress").map(inside)),
    canStart: (startable.get(card.id) ?? []).map(inside),
  });
  const quietDays = (task: Task) => daysBetween(localDay(new Date(touched(task))), today);
  const finishedOn = (task: Task) => (task.completedAt ? localDay(new Date(task.completedAt)) : "");
  const due = dueTasks(ws, today, dueDays);

  return {
    today,
    dueWithinDays: dueDays,
    active: buildFocus(ws).active.map(inCard),
    paused: open
      .filter((task) => task.status === "paused")
      .map((task) => ({ ...brief(task), reason: events.get(task.id)?.desc ?? null, since: localDay(new Date(events.get(task.id)?.occurredAt ?? task.createdAt)) })),
    overdue: due.filter(({ state }) => state === "overdue").map(({ task }) => brief(task)),
    dueSoon: due.filter(({ state }) => state !== "overdue").map(({ task }) => brief(task)),
    finished: ws.tasks.filter((task) => finishedOn(task) >= addDays(today, -1)).map((task) => ({ ...brief(task), day: finishedOn(task) })),
    quiet: open.filter((task) => task.status === "in_progress" && quietDays(task) >= QUIET_DAYS).map((task) => ({ ...brief(task), days: quietDays(task) })),
  };
}
