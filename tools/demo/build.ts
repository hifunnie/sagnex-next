import { addDays, findProblems, localDay, NO_FILTER, type Filter, type Priority, type Scope, type TagColor, type TaskStatus, type Workspace } from "../../packages/domain/src/index.ts";

/** 把简短的写法变成一份完整的数据。日期都写成“几天前”，以今天为准。 */

export interface TaskSeed {
  id: string;
  title: string;
  /** 状态怎么一步步变过来的，例如 "40 go; 35 wait 等资料; 20 done"。空着就是待开始 */
  log?: string;
  about?: string;
  /** 几天后截止，负数是已经过了几天 */
  due?: number;
  pri?: Priority;
}

export interface StreamSeed {
  id: string;
  title?: string;
  about?: string;
  tasks: TaskSeed[];
  /** 先后，例如 "a>b>c, a>d"。不写就按次序连成一条 */
  order?: string;
  /** 几天前归档 */
  archived?: number;
}

export interface CardSeed {
  id: string;
  title: string;
  about?: string;
  /** 几天前新建 */
  made: number;
  tags?: string[];
  archived?: number;
  streams?: StreamSeed[];
}

export interface DemoSeed {
  tags: [name: string, color: TagColor][];
  cards: CardSeed[];
  /** 两端各写成 "card 编号"、"stream 编号" 或 "task 编号" */
  links: [from: string, to: string, text?: string][];
  /** 写在谁上面、几天前写的、内容、几天前改过 */
  notes: [on: string, ago: number, text: string, edited?: number][];
  filters: [name: string, filter: Partial<Filter>][];
}

const TO: Record<string, TaskStatus> = { go: "in_progress", wait: "paused", done: "done", todo: "todo" };
/** 一起暂停的几条，用 batch 代替 wait */
const BATCH = "batch";

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const now = Date.now();
const today = localDay(new Date());
let count = 0;

/** 几天前的某个时刻。一天里分散开，次序和写的次序一样，不会晚于现在。 */
function moment(ago: number, minutes = 0): string {
  return new Date(Math.min(now - ago * DAY - (ago === 0 ? 90 - minutes : 0) * MINUTE + (ago === 0 ? 0 : minutes * MINUTE), now)).toISOString();
}

const place = (text: string): { type: Scope; id: string } => {
  const [type = "", id = ""] = text.split(" ");
  return { type: type as Scope, id };
};

/** 一步状态变化，例如 "35 wait 等资料"。 */
function readStep(id: string, step: string) {
  const [ago = "", word = "", ...reason] = step.split(" ");
  const toStatus = word === BATCH ? "paused" : TO[word];
  if (!toStatus) throw new Error(`${id}：看不懂“${step}”`);
  return { toStatus, together: word === BATCH, desc: reason.join(" ") || null, occurredAt: moment(Number(ago), 5 + ((count += 7) % 80)) };
}

function addTask(ws: Workspace, streamId: string, made: number, seed: TaskSeed): void {
  const { id, title, log = "", about = null, due, pri = "normal" } = seed;
  const createdAt = moment(made);
  let status: TaskStatus = "todo";
  let at = createdAt;
  for (const [index, step] of log.split(";").map((part) => part.trim()).filter(Boolean).entries()) {
    const { toStatus, together, desc, occurredAt } = readStep(id, step);
    at = occurredAt;
    ws.statusEvents.push({ id: `e${count}`, taskId: id, seq: index + 1, fromStatus: status, toStatus, desc, occurredAt, batchId: together ? `batch-${streamId.split("-")[0]}` : null, rev: 1 });
    status = toStatus;
  }
  ws.tasks.push({ id, streamId, title, description: about, status, priority: pri, dueAt: due === undefined ? null : addDays(today, due), completedAt: status === "done" ? at : null, createdAt, updatedAt: at, rev: 1 });
}

function addCard(ws: Workspace, { id, title, about = null, made, tags = [], archived, streams = [] }: CardSeed): void {
  const createdAt = moment(made);
  const dates = { createdAt, updatedAt: createdAt, rev: 1 };
  const when = (ago?: number) => (ago === undefined ? null : moment(ago, 85));
  ws.cards.push({ ...dates, id, title, description: about, archivedAt: when(archived) });
  for (const name of tags) ws.cardTags.push({ cardId: id, tagId: `tag-${name}`, createdAt });
  for (const row of streams) {
    ws.streams.push({ ...dates, id: row.id, cardId: id, title: row.title ?? null, description: row.about ?? null, archivedAt: when(row.archived) });
    row.tasks.forEach((task) => addTask(ws, row.id, made, task));
    const order = row.order ?? row.tasks.map((task) => task.id).join(">");
    const pairs = order.split(",").flatMap((chain) => {
      const ids = chain.trim().split(">");
      return ids.slice(1).map((to, index) => [ids[index] ?? "", to] as const);
    });
    ws.hardLinks.push(...pairs.map(([fromTaskId, toTaskId]) => ({ fromTaskId, toTaskId, description: null, createdAt })));
  }
}

/** 造出完整的数据，并用程序自己的规则检查一遍。 */
export function buildDemo({ tags, cards, links, notes, filters }: DemoSeed): Workspace {
  const ws: Workspace = { cards: [], streams: [], tasks: [], statusEvents: [], hardLinks: [], softLinks: [], notes: [], tags: [], cardTags: [], savedFilters: [] };
  const oldest = moment(Math.max(...cards.map((card) => card.made)));
  const dates = { createdAt: oldest, updatedAt: oldest, rev: 1 };
  ws.tags.push(...tags.map(([name, color]) => ({ ...dates, id: `tag-${name}`, name, color })));
  cards.forEach((card) => addCard(ws, card));
  const madeAt = (id: string) => [...ws.cards, ...ws.streams, ...ws.tasks].find((row) => row.id === id)?.createdAt ?? oldest;
  links.forEach(([one, two, text], index) => {
    const [from, to] = [place(one), place(two)];
    // 两端都有了之后，才可能有关联。
    const createdAt = [madeAt(from.id), madeAt(to.id)].toSorted().at(-1) ?? oldest;
    ws.softLinks.push({ id: `link-${index}`, fromType: from.type, fromId: from.id, toType: to.type, toId: to.id, description: text ?? null, createdAt, updatedAt: createdAt, rev: 1 });
  });
  notes.forEach(([on, ago, content, edited], index) => {
    const { type, id } = place(on);
    ws.notes.push({ id: `note-${index}`, targetType: type, targetId: id, content, createdAt: moment(ago, 60 + (index % 20)), updatedAt: edited === undefined ? null : moment(edited, 88), rev: 1 });
  });
  filters.forEach(([name, filter], index) => ws.savedFilters.push({ ...dates, id: `filter-${index}`, name, filter: { ...NO_FILTER, ...filter } }));
  const problems = findProblems(ws);
  if (problems.length > 0) throw new Error(`模拟数据对不上：\n${problems.join("\n")}`);
  return ws;
}
