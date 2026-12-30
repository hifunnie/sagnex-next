import type { Card, Scope, Stream, Task, Workspace } from "../model/workspace.ts";

export interface Place {
  card: Card;
  stream: Stream | null;
  task: Task | null;
  /** 自己或上一级已归档，这时只能看不能改 */
  archived: boolean;
}

type Rows = Pick<Workspace, "cards" | "streams" | "tasks">;

const byId = <T extends { id: string }>(rows: readonly T[]) => new Map(rows.map((row) => [row.id, row]));

/** 要连着找很多项时用它，只整理一次数据。 */
export function createPlacer(ws: Rows): (type: Scope, id: string) => Place | null {
  const cards = byId(ws.cards);
  const streams = byId(ws.streams);
  const tasks = byId(ws.tasks);
  return (type, id) => {
    const task = (type === "task" && tasks.get(id)) || null;
    const stream = streams.get(type === "stream" ? id : (task?.streamId ?? "")) ?? null;
    const card = cards.get(type === "card" ? id : (stream?.cardId ?? ""));
    if (!card) return null;
    return { card, stream, task, archived: [card, stream].some((row) => row && row.archivedAt !== null) };
  };
}

/** 找到一项内容属于哪张卡片、哪条任务流。找不到时为 null。 */
export function placeOf(ws: Rows, type: Scope, id: string): Place | null {
  return createPlacer(ws)(type, id);
}
