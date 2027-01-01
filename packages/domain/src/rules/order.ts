import type { HardLink, Task, Workspace } from "../model/workspace.ts";

type Link = Pick<HardLink, "fromTaskId" | "toTaskId">;

/** 从 start 出发，沿着 next 能走到的所有任务，包括 start 自己。 */
function reach(start: string, next: Map<string, string[]>): Set<string> {
  const seen = new Set([start]);
  // 遍历 Set 时新加入的元素也会被访问到。
  for (const id of seen) next.get(id)?.forEach((other) => seen.add(other));
  return seen;
}

function neighbors(pairs: readonly (readonly [string, string])[]): Map<string, string[]> {
  return new Map([...Map.groupBy(pairs, ([from]) => from)].map(([from, group]) => [from, group.map(([, to]) => to)]));
}

/** 一个任务和它后面的全部任务，中间隔着别的也算。 */
export const tasksAfter = (links: readonly Link[], id: string): Set<string> => reach(id, neighbors(links.map((link) => [link.fromTaskId, link.toTaskId])));

/** before 是不是排在 after 之前，中间隔着别的任务也算。同一个任务也返回 true。 */
export function comesBefore(links: readonly Link[], before: string, after: string): boolean {
  return tasksAfter(links, before).has(after);
}

/** 两个任务有没有先后，不管谁在前（关联-2）。 */
export const inOrder = (links: readonly Link[], a: string, b: string): boolean => comesBefore(links, a, b) || comesBefore(links, b, a);

/** 加上 from → to 后，先后顺序会不会绕成一圈。 */
export const wouldLoop = (links: readonly Link[], from: string, to: string): boolean => comesBefore(links, to, from);

/** 现有的先后顺序里有没有绕成一圈。 */
export function hasLoop(links: readonly Link[]): boolean {
  const waiting = new Map<string, number>();
  for (const { toTaskId } of links) waiting.set(toTaskId, (waiting.get(toTaskId) ?? 0) + 1);
  const next = neighbors(links.map((link) => [link.fromTaskId, link.toTaskId]));
  const ready = new Set(links.map((link) => link.fromTaskId).filter((id) => !waiting.has(id)));
  let used = 0;
  for (const id of ready) {
    for (const other of next.get(id) ?? []) {
      used += 1;
      const left = (waiting.get(other) ?? 0) - 1;
      waiting.set(other, left);
      if (left === 0) ready.add(other);
    }
  }
  return used < links.length;
}

/** 把任务按是否连在一起分组。一条任务流里可以有几组，组和组之间没有先后（流-0）。 */
export function connectedGroups(taskIds: readonly string[], links: readonly Link[]): string[][] {
  const next = neighbors(
    links.flatMap(({ fromTaskId, toTaskId }) => [[fromTaskId, toTaskId] as const, [toTaskId, fromTaskId] as const]),
  );
  const grouped = new Set<string>();
  const groups: string[][] = [];
  for (const id of taskIds) {
    if (grouped.has(id)) continue;
    const group = [...reach(id, next)];
    group.forEach((member) => grouped.add(member));
    groups.push(group);
  }
  return groups;
}

type Dated = Pick<Task, "id" | "createdAt">;

/** 先创建的排前面，同时创建的按编号排，保证每次顺序一样。 */
export function byCreation(a: Dated, b: Dated): number {
  if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? -1 : 1;
  return a.id < b.id ? -1 : 1;
}

/** 按先后顺序排列任务：前面的任务一定排在后面的任务之前。 */
export function sortByOrder<T extends Dated>(tasks: readonly T[], links: readonly Link[]): T[] {
  const left = new Set(tasks.toSorted(byCreation));
  const sorted: T[] = [];
  while (left.size > 0) {
    const waiting = new Set([...left].map((task) => task.id));
    const next = [...left].find((task) => !links.some((link) => link.toTaskId === task.id && waiting.has(link.fromTaskId)));
    if (!next) throw new Error("先后顺序绕成了一圈");
    left.delete(next);
    sorted.push(next);
  }
  return sorted;
}

/** 还没做完的前一步。改为进行中或已完成时用来提醒，不拦住（任务-4）。 */
export function unfinishedBefore(ws: Pick<Workspace, "tasks" | "hardLinks">, taskId: string): Task[] {
  const before = new Set(ws.hardLinks.filter((link) => link.toTaskId === taskId).map((link) => link.fromTaskId));
  return ws.tasks.filter((task) => before.has(task.id) && task.status !== "done");
}
