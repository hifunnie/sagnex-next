import type { Workspace } from "../../packages/domain/src/index.ts";

/** 把一份数据复制成很多份，每份的编号不同，用来看内容很多时还顺不顺。标签和筛选不复制。 */
export function many(ws: Workspace, times: number): Workspace {
  const kept = new Set([...ws.tags, ...ws.savedFilters].map((row) => row.id));
  const copy = <T extends object>(rows: readonly T[], n: number): T[] =>
    rows.map((row) => Object.fromEntries(Object.entries(row).map(([key, value]: [string, unknown]) => [key, isId(key, value) ? `${value}~${n}` : value])) as T);
  const isId = (key: string, value: unknown): value is string => /^id$|Id$/.test(key) && typeof value === "string" && !kept.has(value);
  const repeat = <T extends object>(rows: readonly T[]) => [...rows, ...Array.from({ length: times - 1 }, (_, n) => copy(rows, n + 1)).flat()];
  return {
    ...ws,
    cards: repeat(ws.cards),
    streams: repeat(ws.streams),
    tasks: repeat(ws.tasks),
    statusEvents: repeat(ws.statusEvents),
    hardLinks: repeat(ws.hardLinks),
    softLinks: repeat(ws.softLinks),
    notes: repeat(ws.notes),
    cardTags: repeat(ws.cardTags),
  };
}
