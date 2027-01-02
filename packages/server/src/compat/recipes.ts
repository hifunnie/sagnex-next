import { type CommandInput, type CommandName, DUE_DAYS, type Filter, MOTIONS, PRIORITIES, type Scope, TAG_COLORS, TASK_STATUSES, type TaskPlace, type TaskStatus, type Workspace } from "@sagnex/domain";
import type { Dice } from "./dice.ts";

/** 每种操作怎么随机写一份内容。现在的数据做不了时为 null。加了新操作，这里不写就通不过类型检查。 */
type Recipes = { [N in CommandName]: (ws: Workspace, dice: Dice) => CommandInput<N> | null };

/** 容易出错的写法都要有：空格、换行、引号、表情、很长的、像代码的。 */
const TITLES = ["订机票", "  前后有空格  ", "写“总结”", "it's \"ok\"", "👨‍👩‍👧 家庭聚会", "'; DROP TABLE tasks; --", "<b>加粗</b>", "0", "null", "很长的名称".repeat(40)];
const BODIES = [...TITLES, "第一行\n第二行\r\n\n第四行", "\t缩进\\n", "𠮷野家 é ﷽", "长".repeat(5000)];
const REASONS = ["等回复", "先做另一件\n再回来", "🙂".repeat(140), "", "因为 \"重要\""];
const DAYS = ["2024-02-29", "2026-12-31", "2027-01-01", "2030-06-15"];

const title = (dice: Dice) => dice.pick(TITLES) ?? "名称";
const maybe = (dice: Dice, from: readonly string[]) => (dice.chance(50) ? (dice.pick(from) ?? null) : null);
const taskFields = (dice: Dice) => ({ title: title(dice), description: maybe(dice, BODIES), priority: dice.pick(PRIORITIES) ?? "normal", dueAt: maybe(dice, DAYS) });

const ROWS = { card: "cards", stream: "streams", task: "tasks" } as const;
function target(ws: Workspace, dice: Dice): { type: Scope; id: string } | null {
  const type = dice.pick(["card", "stream", "task"] as const) ?? "card";
  const row = dice.pick<{ id: string }>(ws[ROWS[type]]);
  return row ? { type, id: row.id } : null;
}
const idOf = (rows: readonly { id: string }[], dice: Dice) => {
  const row = dice.pick(rows);
  return row ? { id: row.id } : null;
};
/** 有这种状态的任务的卡片。 */
const cardsWith = (ws: Workspace, status: TaskStatus) => {
  const streams = new Set(ws.tasks.filter((task) => task.status === status).map((task) => task.streamId));
  return ws.cards.filter((card) => ws.streams.some((stream) => stream.cardId === card.id && streams.has(stream.id)));
};
/** 两个不同的。 */
function pair<T extends { id: string }>(rows: readonly T[], dice: Dice): [T, T] | null {
  const one = dice.pick(rows);
  const other = dice.pick(rows.filter((row) => row !== one));
  return one && other ? [one, other] : null;
}

function place(ws: Workspace, dice: Dice): TaskPlace | null {
  const task = dice.pick(ws.tasks);
  const stream = dice.pick(ws.streams);
  if (task && dice.chance(60)) return { kind: dice.chance(50) ? "after" : "before", taskId: task.id };
  return stream ? { kind: "in-stream", streamId: stream.id } : null;
}

function filter(ws: Workspace, dice: Dice): Filter {
  const tag = dice.pick(ws.tags);
  return { keyword: title(dice), statuses: dice.chance(50) ? ["paused", "empty"] : [], priorities: dice.chance(50) ? ["high"] : [], tagIds: tag ? [tag.id] : [], due: dice.pick(["overdue", "soon", "none", null] as const) ?? null, archived: dice.chance(30) };
}

/** 改一项：from 是现在的内容。 */
function edit<T extends { id: string }, K extends string & keyof T>(rows: readonly T[], dice: Dice, next: Pick<T, K>) {
  const row = dice.pick(rows);
  if (!row) return null;
  const from = Object.fromEntries(Object.keys(next).map((key) => [key, row[key as K]])) as Pick<T, K>;
  return { id: row.id, from, to: next };
}

const MAKE: Pick<Recipes, "create-card" | "create-stream" | "create-task" | "create-tag" | "add-note" | "add-soft-link" | "save-filter"> = {
  "create-card": (ws, dice) => ({ id: dice.id(), title: title(dice), description: maybe(dice, BODIES), tagIds: ws.tags.filter(() => dice.chance(20)).map((tag) => tag.id), newTags: [] }),
  "create-stream": (ws, dice) => {
    const card = dice.pick(ws.cards);
    return card ? { id: dice.id(), cardId: card.id, title: title(dice), description: maybe(dice, BODIES), tasks: Array.from({ length: dice.below(4) }, () => ({ id: dice.id(), title: title(dice) })) } : null;
  },
  "create-task": (ws, dice) => {
    const where = place(ws, dice);
    return where ? { ...taskFields(dice), id: dice.id(), status: dice.chance(50) ? "todo" : "in_progress", place: where, note: dice.chance(30) ? title(dice) : null } : null;
  },
  "create-tag": (ws, dice) => ({ id: dice.id(), name: `${title(dice)}${dice.below(1000)}`, color: dice.pick(TAG_COLORS) ?? "slate", cardId: dice.pick(ws.cards)?.id ?? null }),
  "add-note": (ws, dice) => {
    const on = target(ws, dice);
    return on ? { id: dice.id(), targetType: on.type, targetId: on.id, content: dice.pick(BODIES) ?? "备注" } : null;
  },
  "add-soft-link": (ws, dice) => {
    const [from, to] = [target(ws, dice), target(ws, dice)];
    return from && to ? { id: dice.id(), fromType: from.type, fromId: from.id, toType: to.type, toId: to.id, description: maybe(dice, REASONS) } : null;
  },
  "save-filter": (ws, dice) => ({ id: dice.id(), name: `${title(dice)}${dice.below(1000)}`, filter: filter(ws, dice) }),
};

const CHANGE: Pick<Recipes, "update-card" | "update-stream" | "update-task" | "update-tag" | "update-note" | "update-link" | "update-soft-link" | "rename-filter" | "set-task-status" | "set-archived" | "pause-card" | "resume-card" | "tag-card" | "change-settings"> = {
  "update-card": (ws, dice) => edit(ws.cards, dice, { title: title(dice), description: maybe(dice, BODIES) }),
  "update-stream": (ws, dice) => edit(ws.streams, dice, { title: title(dice), description: maybe(dice, BODIES) }),
  "update-task": (ws, dice) => edit(ws.tasks, dice, taskFields(dice)),
  "update-tag": (ws, dice) => edit(ws.tags, dice, { name: `${title(dice)}${dice.below(1000)}`, color: dice.pick(TAG_COLORS) ?? "slate" }),
  "update-note": (ws, dice) => {
    const note = dice.pick(ws.notes);
    return note ? { id: note.id, from: note.content, to: dice.pick(BODIES) ?? "备注" } : null;
  },
  "update-link": (ws, dice) => {
    const link = dice.pick(ws.hardLinks);
    return link ? { fromTaskId: link.fromTaskId, toTaskId: link.toTaskId, from: link.description, to: maybe(dice, REASONS) } : null;
  },
  "update-soft-link": (ws, dice) => {
    const link = dice.pick(ws.softLinks);
    return link ? { id: link.id, from: link.description, to: maybe(dice, REASONS) } : null;
  },
  "rename-filter": (ws, dice) => {
    const saved = dice.pick(ws.savedFilters);
    return saved ? { id: saved.id, from: saved.name, to: `${title(dice)}${dice.below(1000)}` } : null;
  },
  "set-task-status": (ws, dice) => {
    const task = dice.pick(ws.tasks);
    return task ? { id: task.id, from: task.status, to: dice.pick(TASK_STATUSES) ?? "done", desc: maybe(dice, REASONS) } : null;
  },
  "set-archived": (ws, dice) => {
    const on = target(ws, dice);
    return on && on.type !== "task" ? { type: on.type, id: on.id, archived: dice.chance(40) } : null;
  },
  "pause-card": (ws, dice) => {
    const card = idOf(cardsWith(ws, "in_progress"), dice);
    return card && { ...card, desc: maybe(dice, REASONS) };
  },
  "resume-card": (ws, dice) => idOf(cardsWith(ws, "paused"), dice),
  "tag-card": (ws, dice) => {
    const [card, tag] = [dice.pick(ws.cards), dice.pick(ws.tags)];
    return card && tag ? { cardId: card.id, tagId: tag.id, on: dice.chance(70) } : null;
  },
  "change-settings": (_, dice) => ({ dueDays: dice.pick([...DUE_DAYS, 1, 45, 999]) ?? 14, motion: dice.pick(MOTIONS) ?? "system", blur: dice.chance(50) }),
};

const MOVE: Pick<Recipes, "link-tasks" | "unlink-tasks" | "attach-stream" | "merge-streams" | "split-stream" | "move-task" | "merge-tags"> = {
  "link-tasks": (ws, dice) => {
    const two = pair(ws.tasks, dice);
    return two && { fromTaskId: two[0].id, toTaskId: two[1].id, description: maybe(dice, REASONS), emptied: dice.chance(50) ? "keep" : "delete" };
  },
  "unlink-tasks": (ws, dice) => {
    const link = dice.pick(ws.hardLinks);
    return link ? { fromTaskId: link.fromTaskId, toTaskId: link.toTaskId } : null;
  },
  "attach-stream": (ws, dice) => {
    const [task, stream] = [dice.pick(ws.tasks), dice.pick(ws.streams)];
    return task && stream ? { taskId: task.id, streamId: stream.id, description: maybe(dice, REASONS) } : null;
  },
  "merge-streams": (ws, dice) => {
    const cardId = dice.pick(ws.streams)?.cardId;
    const two = pair(ws.streams.filter((stream) => stream.cardId === cardId), dice);
    return two && { id: two[0].id, intoId: two[1].id };
  },
  "split-stream": (ws, dice) => {
    const task = dice.pick(ws.tasks);
    return task ? { id: dice.id(), taskId: task.id, title: title(dice) } : null;
  },
  "move-task": (ws, dice) => {
    const [task, stream] = [dice.pick(ws.tasks), dice.pick(ws.streams)];
    return task && stream ? { id: task.id, streamId: stream.id, emptied: dice.chance(50) ? "keep" : "delete" } : null;
  },
  "merge-tags": (ws, dice) => {
    const two = pair(ws.tags, dice);
    return two && { id: two[0].id, intoId: two[1].id };
  },
};

export const RECIPES: Recipes = {
  ...MAKE,
  ...CHANGE,
  ...MOVE,
  "delete-card": (ws, dice) => idOf(ws.cards, dice),
  "delete-stream": (ws, dice) => idOf(ws.streams.filter((stream) => !ws.tasks.some((task) => task.streamId === stream.id)), dice),
  "delete-task": (ws, dice) => {
    const task = idOf(ws.tasks, dice);
    return task && { ...task, rest: dice.chance(50) ? "join" : "cut" };
  },
  "delete-note": (ws, dice) => {
    const note = dice.pick(ws.notes);
    return note ? { id: note.id, rev: note.rev } : null;
  },
  "delete-soft-link": (ws, dice) => idOf(ws.softLinks, dice),
  "delete-tag": (ws, dice) => idOf(ws.tags, dice),
  "delete-filter": (ws, dice) => idOf(ws.savedFilters, dice),
  undo: () => ({ id: null }),
};

/** 新建的多做几次，不然数据会被删光；改的其次，各种状态才都会有；剩下的是移动和删除。 */
export const GROUPS: readonly { percent: number; names: CommandName[] }[] = [
  { percent: 40, names: Object.keys(MAKE) as CommandName[] },
  { percent: 30, names: Object.keys(CHANGE) as CommandName[] },
  { percent: 10, names: ["set-task-status", "create-task", "link-tasks"] },
  { percent: 20, names: Object.keys(RECIPES) as CommandName[] },
];
