import type { Task, Workspace } from "../model/workspace.ts";
import { byCreation } from "../rules/order.ts";
import { createPlacer, type Place } from "../rules/place.ts";
import { linkEnds, softLinkProblem, type LinkedItem, type Target } from "../rules/soft-links.ts";
import { linkProblem } from "../rules/streams.ts";

/** 可以选作前一步或后一步的任务。会绕圈、重复的不在里面（详情-11）。 */
export function linkableTasks(ws: Workspace, taskId: string, side: "before" | "after"): Task[] {
  return ws.tasks
    .filter((task) => (side === "before" ? linkProblem(ws, task.id, taskId) : linkProblem(ws, taskId, task.id)) === null)
    .toSorted(byCreation);
}

/** 从一个任务拖线出去，能连到哪些任务。soft 是还能选“只是有关联”（详情-16）。 */
export function dragTargets(ws: Workspace, taskId: string): { id: string; sameStream: boolean; soft: boolean }[] {
  const streamId = ws.tasks.find((task) => task.id === taskId)?.streamId;
  return linkableTasks(ws, taskId, "after").map((task) => ({
    id: task.id,
    sameStream: task.streamId === streamId,
    soft: softLinkProblem(ws, { type: "task", id: taskId }, { type: "task", id: task.id }) === null,
  }));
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
