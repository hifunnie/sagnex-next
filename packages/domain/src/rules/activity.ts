import type { Card, Workspace } from "../model/workspace.ts";
import { createPlacer } from "./place.ts";

type Rows = Pick<Workspace, "cards" | "streams" | "tasks" | "statusEvents" | "notes">;

/** 每张卡片动过的时刻：改过状态、写过备注。没动过的卡片不在里面。 */
export function activityByCard(ws: Rows): Map<string, string[]> {
  const placeOf = createPlacer(ws);
  const times = new Map<string, string[]>();
  const add = (cardId: string | undefined, time: string) => {
    if (!cardId) return;
    const mine = times.get(cardId);
    if (mine) mine.push(time);
    else times.set(cardId, [time]);
  };
  for (const row of ws.statusEvents) add(placeOf("task", row.taskId)?.card.id, row.occurredAt);
  for (const row of ws.notes) add(placeOf(row.targetType, row.targetId)?.card.id, row.createdAt);
  return times;
}

/** 最近一次动过的时刻，没动过就是建卡片的时刻。 */
export function lastActiveAt(card: Card, times: readonly string[] = []): string {
  return times.reduce((latest, time) => (time > latest ? time : latest), card.createdAt);
}
