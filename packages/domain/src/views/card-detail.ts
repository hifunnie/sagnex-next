import type { Card, HardLink, Stream, Tag, Task, Workspace } from "../model/workspace.ts";
import { byCreation, hasLoop, sortByOrder } from "../rules/order.ts";
import { rowsWhere } from "../rules/rows.ts";
import { type Summary, summarize } from "../rules/summary.ts";
import { tagsOf } from "../rules/tags.ts";

export interface DetailStream {
  stream: Stream;
  summary: Summary;
  /** 按先后排好 */
  tasks: Task[];
  links: HardLink[];
}

export interface CardDetail {
  card: Card;
  summary: Summary;
  tags: Tag[];
  /** 没归档、还没全部做完的，先建的在前。空的也在这里 */
  streams: DetailStream[];
  /** 没归档、全部做完的（详情-8） */
  finished: DetailStream[];
  /** 单独归档的（详情-14） */
  archived: DetailStream[];
}

/** “卡片详情”要显示的内容。卡片不存在时为 null。 */
export function buildCardDetail(ws: Workspace, cardId: string): CardDetail | null {
  const card = ws.cards.find((row) => row.id === cardId);
  if (!card) return null;
  const all = rowsWhere(ws.streams, "cardId", cardId)
    .toSorted(byCreation)
    .map((stream) => {
      const tasks = rowsWhere(ws.tasks, "streamId", stream.id);
      const links = tasks.flatMap((task) => rowsWhere(ws.hardLinks, "toTaskId", task.id));
      return { stream, summary: summarize(tasks), tasks: sortByOrder(tasks, links), links };
    });
  const open = all.filter(({ stream }) => stream.archivedAt === null);
  return {
    card,
    summary: summarize(open.flatMap(({ tasks }) => tasks)),
    tags: tagsOf(ws, cardId),
    streams: open.filter(({ summary }) => summary.status !== "done"),
    finished: open.filter(({ summary }) => summary.status === "done"),
    archived: all.filter(({ stream }) => stream.archivedAt !== null),
  };
}

export interface FoldedStream {
  /** 没做完的任务，照常显示 */
  tasks: Task[];
  /** 收起来的，每一组合成一个“✓ 数字” */
  folds: { id: string; count: number }[];
  /** 收起后还要画的先后，两端是任务或收起来的一组 */
  links: { from: string; to: string }[];
}

const linksBetween = (links: readonly HardLink[], groupOf: ReadonlyMap<string, string>) => {
  const nameOf = (id: string) => groupOf.get(id) ?? id;
  return links
    .map((link) => ({ fromTaskId: nameOf(link.fromTaskId), toTaskId: nameOf(link.toTaskId) }))
    .filter((link) => link.fromTaskId !== link.toTaskId);
};

/**
 * 收起已完成的任务：连在一起的合成一组（详情-7）。
 * 两个已完成的之间还隔着没做完的任务时不合并，否则先后会绕成一圈。
 */
export function foldDone({ tasks, links }: Pick<DetailStream, "tasks" | "links">): FoldedStream {
  const done = tasks.filter((task) => task.status === "done");
  let groupOf = new Map(done.map((task) => [task.id, `fold ${task.id}`]));
  const inner = links.filter((link) => groupOf.has(link.fromTaskId) && groupOf.has(link.toTaskId));
  let changed = true;
  while (changed) {
    changed = false;
    for (const { fromTaskId, toTaskId } of inner) {
      const keep = groupOf.get(fromTaskId);
      const drop = groupOf.get(toTaskId);
      if (!keep || keep === drop) continue;
      const merged = new Map([...groupOf].map(([id, group]) => [id, group === drop ? keep : group]));
      if (hasLoop(linksBetween(links, merged))) continue;
      groupOf = merged;
      changed = true;
    }
  }
  // 前后都没有任务的几组之间没有先后，也合成一组。
  const linked = new Set(linksBetween(links, groupOf).flatMap((link) => [link.fromTaskId, link.toTaskId]));
  const [alone] = [...groupOf.values()].filter((group) => !linked.has(group));
  const counts = Map.groupBy(groupOf.values(), (group) => (linked.has(group) ? group : (alone ?? group)));
  const pairs = new Set(linksBetween(links, groupOf).map((link) => JSON.stringify([link.fromTaskId, link.toTaskId])));
  return {
    tasks: tasks.filter((task) => task.status !== "done"),
    folds: [...counts].map(([id, members]) => ({ id, count: members.length })),
    links: [...pairs].map((pair) => {
      const [from, to] = JSON.parse(pair) as [string, string];
      return { from, to };
    }),
  };
}
