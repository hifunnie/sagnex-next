import type { Workspace } from "@sagnex/domain";

type Row = Record<string, unknown>;
const TEXTS = [["cards", "title"], ["cards", "description"], ["streams", "description"], ["tasks", "title"], ["tasks", "description"], ["notes", "content"]] as const;
/** 名称只有一行，也不会太长，不用查后面几种。 */
const ODD: readonly { what: string; looks: RegExp; anywhere: boolean }[] = [
  { what: "引号", looks: /["']/, anywhere: true },
  { what: "表情", looks: /\p{Extended_Pictographic}/u, anywhere: true },
  { what: "像代码的", looks: /DROP TABLE|<b>/, anywhere: true },
  { what: "换行", looks: /\n/, anywhere: false },
  { what: "回车", looks: /\r/, anywhere: false },
  { what: "很长的", looks: /^[^]{5000}$/, anywhere: false },
];
const SCOPES = ["card", "stream", "task"];

const has = (rows: readonly object[], want: Row) => (rows as Row[]).some((row) => Object.entries(want).every(([key, value]) => row[key] === value));
/** 有没有一个任务，在 end 这一端连着不止一个。 */
const isShared = (ws: Workspace, end: "fromTaskId" | "toTaskId") => new Set(ws.hardLinks.map((link) => link[end])).size < ws.hardLinks.length;

function cases(ws: Workspace): Record<string, boolean> {
  const found: Record<string, boolean> = {
    "归档的卡片": ws.cards.some((card) => card.archivedAt !== null),
    "归档的任务流": ws.streams.some((stream) => stream.archivedAt !== null),
    "空的卡片": ws.cards.some((card) => !has(ws.streams, { cardId: card.id })),
    "空的任务流": ws.streams.some((stream) => !has(ws.tasks, { streamId: stream.id })),
    "没有先后的几个任务在同一条": ws.streams.some((stream) => ws.tasks.filter((task) => task.streamId === stream.id && !has(ws.hardLinks, { toTaskId: task.id })).length > 1),
    "分叉": isShared(ws, "fromTaskId"),
    "汇合": isShared(ws, "toTaskId"),
    "先后写了说明": ws.hardLinks.some((link) => link.description),
    "有截止日期": ws.tasks.some((task) => task.dueAt !== null),
    "没有截止日期": has(ws.tasks, { dueAt: null }),
    "一起暂停": ws.statusEvents.some((event) => event.batchId !== null),
    "状态改过几次": ws.statusEvents.some((event) => event.seq > 2),
    "改状态写了原因": ws.statusEvents.some((event) => event.desc),
    "改过的备注": ws.notes.some((note) => note.updatedAt !== null),
    "筛选带着标签": ws.savedFilters.some(({ filter }) => filter.tagIds.length > 0),
  };
  for (const status of ["todo", "in_progress", "paused", "done"]) found[`状态 ${status}`] = has(ws.tasks, { status });
  for (const priority of ["high", "normal", "low"]) found[`优先级 ${priority}`] = has(ws.tasks, { priority });
  for (const scope of SCOPES) {
    found[`备注写在 ${scope}`] = has(ws.notes, { targetType: scope });
    for (const other of SCOPES) found[`关联 ${[scope, other].toSorted().join(" ")}`] = has(ws.softLinks, { fromType: scope, toType: other }) || has(ws.softLinks, { fromType: other, toType: scope });
  }
  for (const [rows, column] of TEXTS) {
    for (const { what, looks, anywhere } of ODD) {
      if (anywhere || column !== "title") found[`${rows} 的 ${column} 有${what}`] = (ws[rows] as Row[]).some((row) => looks.test(String(row[column])));
    }
  }
  return found;
}

/** 造出来的数据里少了哪些情况（部署-29）。几份合起来有就行。加了新的字段或状态，要在这里补上。 */
export function missingCases(made: readonly Workspace[]): string[] {
  const all = made.map(cases);
  return Object.keys(all[0] ?? {}).filter((name) => all.every((found) => !found[name]));
}
