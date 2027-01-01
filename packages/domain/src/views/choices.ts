import type { Stream, Task, Workspace } from "../model/workspace.ts";
import { type Connection, connectionOf } from "../rules/matrix.ts";
import { byCreation } from "../rules/order.ts";
import { createPlacer, type Place, placeOf } from "../rules/place.ts";
import { linkEnds, softLinkProblem, type LinkedItem, type Target } from "../rules/soft-links.ts";
import { joinProblem, linkProblem } from "../rules/streams.ts";

/** 可以选作前一步或后一步的任务。会绕圈、重复的不在里面（详情-11）。 */
export function linkableTasks(ws: Workspace, taskId: string, side: "before" | "after"): Task[] {
  return ws.tasks
    .filter((task) => (side === "before" ? linkProblem(ws, task.id, taskId) : linkProblem(ws, taskId, task.id)) === null)
    .toSorted(byCreation);
}

/** 可以和一个任务或任务流接到一起的其他任务流：同一张卡片里没归档的（流-4、详情-11）。 */
export function joinableStreams(ws: Workspace, from: Target): Stream[] {
  const cardId = placeOf(ws, from.type, from.id)?.card.id;
  // 每条任务流的菜单都要用，先挑出这张卡片里的，再逐条判断。
  const near = { ...ws, streams: ws.streams.filter((stream) => stream.cardId === cardId), tasks: ws.tasks.filter((task) => task.id === from.id) };
  return near.streams.filter((stream) => joinProblem(near, from, { type: "stream", id: stream.id }) === null).toSorted(byCreation);
}

/** 从一个任务或任务流拖线出去，在同一张卡片里能连到哪些（详情-15）。 */
export function connectionsFrom(ws: Workspace, from: Target): Connection[] {
  const cardId = placeOf(ws, from.type, from.id)?.card.id;
  const streams = ws.streams.filter((stream) => stream.cardId === cardId);
  const inside = new Set(streams.map((stream) => stream.id));
  // 只看这张卡片里的，卡片很多时也不会慢。
  const tasks = ws.tasks.filter((task) => inside.has(task.streamId));
  const own = new Set(tasks.map((task) => task.id));
  const near = { ...ws, streams, tasks, hardLinks: ws.hardLinks.filter((link) => own.has(link.fromTaskId)) };
  const targets: Target[] = [...near.streams.map(({ id }) => ({ type: "stream" as const, id })), ...near.tasks.map(({ id }) => ({ type: "task" as const, id }))];
  return targets.flatMap((target) => connectionOf(near, from, target) ?? []);
}

/** 可以建立软关联的内容：每张卡片后面跟着它的任务流和任务。 */
export function relatable(ws: Workspace, from: Target): { target: Target; place: Place }[] {
  const placeOf = createPlacer(ws);
  const targets: Target[] = ws.cards.toSorted(byCreation).flatMap((card) => {
    const streams = ws.streams.filter((stream) => stream.cardId === card.id).toSorted(byCreation);
    return [
      { type: "card" as const, id: card.id },
      ...streams.flatMap((stream) => [
        { type: "stream" as const, id: stream.id },
        ...ws.tasks.filter((task) => task.streamId === stream.id).toSorted(byCreation).map(({ id }) => ({ type: "task" as const, id })),
      ]),
    ];
  });
  return targets.flatMap((target) => {
    const place = placeOf(target.type, target.id);
    return place && softLinkProblem(ws, from, target) === null ? [{ target, place }] : [];
  });
}

/** 卡片的关联，包括里面的任务流和任务的。own 是卡片这一端，卡片自己时为 null（抽屉-8）。 */
export function cardLinksOf(ws: Workspace, cardId: string): (LinkedItem & { own: Place | null })[] {
  const placeOf = createPlacer(ws);
  return ws.softLinks
    .flatMap((link) => {
      const ends = linkEnds(link).map((target) => ({ target, place: placeOf(target.type, target.id) }));
      const inside = ends.filter(({ place }) => place?.card.id === cardId);
      const mine = inside.find(({ target }) => target.type === "card") ?? inside[0];
      const other = ends.find((end) => end !== mine);
      if (!mine || !other?.place) return [];
      return [{ link, target: other.target, place: other.place, own: mine.target.type === "card" ? null : mine.place }];
    })
    .toSorted((a, b) => (a.link.createdAt > b.link.createdAt ? -1 : 1));
}
