import { createPlacer, linkEnds, titleOf, type Workspace } from "@sagnex/domain";
import type { MapCard, MapLink } from "@/ui";

/** 过去-1：有任务的卡片都在，包括已归档的。先后用现在的（过去-4）。 */
export function mapCards(ws: Workspace): MapCard[] {
  const tasksOf = Map.groupBy(ws.tasks, (task) => task.streamId);
  const streamsOf = Map.groupBy(ws.streams, (stream) => stream.cardId);
  return ws.cards.flatMap(({ id, title }) => {
    const lanes = (streamsOf.get(id) ?? []).flatMap((stream) => {
      const ids = (tasksOf.get(stream.id) ?? []).map((task) => task.id);
      const links = ws.hardLinks.filter((link) => ids.includes(link.toTaskId)).map(({ fromTaskId, toTaskId }) => ({ from: fromTaskId, to: toTaskId }));
      return ids.length > 0 ? [{ ids, links }] : [];
    });
    return lanes.length > 0 ? [{ id, title, lanes }] : [];
  });
}

/** 过去-12：不同卡片之间的软关联。只有连着任务时才写 taskId，线才进到卡片里面。 */
export function mapLinks(ws: Workspace): MapLink[] {
  const placeOf = createPlacer(ws);
  return ws.softLinks.flatMap((link) => {
    const [a, b] = linkEnds(link).map(({ type, id }) => {
      const place = placeOf(type, id);
      if (!place) return null;
      const name = type === "card" ? place.card.title : `${place.card.title} · ${titleOf(place)}`;
      return { cardId: place.card.id, taskId: place.task?.id ?? null, name };
    });
    return a && b && a.cardId !== b.cardId ? [{ id: link.id, text: link.description, ends: [a, b] as const }] : [];
  });
}
