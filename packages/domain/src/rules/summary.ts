import { PRIORITIES, type Priority, type TaskStatus } from "../model/task.ts";
import type { Task, Workspace } from "../model/workspace.ts";

/** empty 表示一个任务都没有。 */
export type SummaryStatus = TaskStatus | "empty";

export interface Summary {
  status: SummaryStatus;
  /** 未完成任务里最高的优先级；全部完成或没有任务时为 null */
  priority: Priority | null;
  done: number;
  total: number;
}

/** 有一个在进行就算进行中，其次看暂停，再看待开始，都没有就是已完成。 */
const STATUS_ORDER = ["in_progress", "paused", "todo"] as const;

export function summarize(tasks: readonly Pick<Task, "status" | "priority">[]): Summary {
  const open = tasks.filter((task) => task.status !== "done");
  const status = STATUS_ORDER.find((candidate) => open.some((task) => task.status === candidate)) ?? "done";
  return {
    status: tasks.length === 0 ? "empty" : status,
    priority: PRIORITIES.find((candidate) => open.some((task) => task.priority === candidate)) ?? null,
    done: tasks.length - open.length,
    total: tasks.length,
  };
}

export interface WorkspaceSummary {
  cards: Map<string, Summary>;
  streams: Map<string, Summary>;
}

/** 算出每张卡片和每条任务流的状态。卡片不计已归档的任务流。 */
export function summarizeWorkspace({ cards, streams, tasks }: Pick<Workspace, "cards" | "streams" | "tasks">): WorkspaceSummary {
  const tasksOf = Map.groupBy(tasks, (task) => task.streamId);
  const activeStreamsOf = Map.groupBy(
    streams.filter((stream) => stream.archivedAt === null),
    (stream) => stream.cardId,
  );
  const cardTasks = (cardId: string) =>
    (activeStreamsOf.get(cardId) ?? []).flatMap((stream) => tasksOf.get(stream.id) ?? []);
  return {
    cards: new Map(cards.map((card) => [card.id, summarize(cardTasks(card.id))])),
    streams: new Map(streams.map((stream) => [stream.id, summarize(tasksOf.get(stream.id) ?? [])])),
  };
}
