import type { Scope, SoftLink, Workspace } from "../model/workspace.ts";
import { inOrder } from "./order.ts";
import { createPlacer, type Place } from "./place.ts";

export interface Target {
  type: Scope;
  id: string;
}

const isSame = (a: Target, b: Target) => a.type === b.type && a.id === b.id;
export const linkEnds = (link: SoftLink): [Target, Target] => [
  { type: link.fromType, id: link.fromId },
  { type: link.toType, id: link.toId },
];

/** 不分方向：甲和乙、乙和甲是同一个关联（关联-1）。 */
export const pairKey = (link: SoftLink) =>
  linkEnds(link)
    .map(({ type, id }) => `${type} ${id}`)
    .toSorted()
    .join(" - ");

/** 是不是一条任务流和它自己里面的任务，不管谁在前。 */
export function isOwnTask(ws: Workspace, a: Target, b: Target): boolean {
  const [stream, task] = a.type === "stream" ? [a, b] : [b, a];
  return stream.type === "stream" && task.type === "task" && ws.tasks.some((row) => row.id === task.id && row.streamId === stream.id);
}

/** 两项之间的软关联，不管谁在前。 */
export const softLinkBetween = (ws: Workspace, a: Target, b: Target): SoftLink | undefined =>
  ws.softLinks.find((link) => {
    const [x, y] = linkEnds(link);
    return (isSame(x, a) && isSame(y, b)) || (isSame(x, b) && isSame(y, a));
  });

/** 两项内容为什么不能软关联。可以时为 null。 */
export function softLinkProblem(ws: Workspace, from: Target, to: Target): string | null {
  const placeOf = createPlacer(ws);
  const a = placeOf(from.type, from.id);
  const b = placeOf(to.type, to.id);
  if (!a || !b) return "要关联的内容已经不在了。";
  if (a.archived || b.archived) return "已归档的内容不能修改，请先恢复。";
  if (isSame(from, to)) return "不能和自己关联。";
  if (isOwnTask(ws, from, to)) return "任务本来就属于这条任务流，不用再关联。";
  if (a.task && b.task && a.task.streamId === b.task.streamId && inOrder(ws.hardLinks, a.task.id, b.task.id)) return "这两个任务已经有先后，不用再关联。";
  return softLinkBetween(ws, from, to) ? "这两项已经关联过了。" : null;
}

export interface LinkedItem {
  link: SoftLink;
  target: Target;
  place: Place;
}

/** 和某一项软关联的内容，新的在前。不分是谁关联谁。 */
export function softLinksOf(ws: Workspace, target: Target): LinkedItem[] {
  const placeOf = createPlacer(ws);
  return ws.softLinks
    .flatMap((link) => {
      const [from, to] = linkEnds(link);
      const other = isSame(from, target) ? to : isSame(to, target) ? from : null;
      const place = other && placeOf(other.type, other.id);
      return place ? [{ link, target: other, place }] : [];
    })
    .toSorted((a, b) => (a.link.createdAt > b.link.createdAt ? -1 : 1));
}

/** 一项内容显示的名称。 */
export function titleOf({ card, stream, task }: Place): string {
  if (task) return task.title;
  return stream ? (stream.title ?? "未命名任务流") : card.title;
}
