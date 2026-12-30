import { type Settings, settingsSchema, DEFAULT_SETTINGS, type Workspace, workspaceSchema } from "@sagnex/domain";
import type { OldRow, OldTables } from "./taskflow-source.ts";

/** 一张卡片原来的截止日期去了哪里（第一份文档第八节）。 */
export interface DueMove {
  cardId: string;
  card: string;
  due: string;
  /** 移到了哪个任务。为 null 表示写进了卡片说明 */
  taskId: string | null;
  task: string | null;
}

/** 新版不再保存的几项，都能从别的内容算出来（总-2）。cards.dueAt 另外处理。 */
export const DROPPED: Readonly<Record<string, readonly string[]>> = {
  cards: ["dueAt"],
  status_events: ["cardIdAtTime", "createdAt"],
  notes: ["cardIdAtWrite"],
  tags: ["normalizedKey"],
};

export const dueLine = (due: string) => `原截止日期：${due}`;

/** 只有一个任务、还没做完、自己没有日期时，移到那个任务上；其他情况写进卡片说明。 */
export function planDueMoves(old: OldTables): DueMove[] {
  const cardOf = new Map((old["streams"] ?? []).map((row) => [row["id"], row["cardId"]]));
  return (old["cards"] ?? []).flatMap((card) => {
    if (card["dueAt"] === null) return [];
    const tasks = (old["tasks"] ?? []).filter((task) => cardOf.get(task["streamId"] ?? null) === card["id"]);
    const only = tasks.length === 1 && tasks[0]?.["status"] !== "done" && tasks[0]?.["dueAt"] === null ? tasks[0] : null;
    return [{
      cardId: String(card["id"]),
      card: String(card["title"]),
      due: String(card["dueAt"]),
      taskId: only ? String(only["id"]) : null,
      task: only ? String(only["title"]) : null,
    }];
  });
}

const without = (row: OldRow, fields: readonly string[] = []) =>
  Object.fromEntries(Object.entries(row).filter(([field]) => !fields.includes(field)));

/** 换成新版的格式。除了截止日期和不再保存的几项，其他内容原样保留，包括创建和修改时间。 */
export function convert(old: OldTables, moves: readonly DueMove[]): { workspace: Workspace; settings: Settings } {
  if ((old["saved_filters"] ?? []).length > 0) throw new Error("现在这版里有保存的筛选，还没有写它的转换办法，先不导入。");
  const rows = (table: string) => (old[table] ?? []).map((row) => without(row, DROPPED[table]));
  const noted = new Map(moves.filter((move) => !move.taskId).map((move) => [move.cardId, move.due]));
  const moved = new Map(moves.filter((move) => move.taskId).map((move) => [move.taskId, move.due]));
  const workspace = workspaceSchema.parse({
    cards: rows("cards").map((row) => {
      const due = noted.get(String(row["id"]));
      return due ? { ...row, description: [row["description"], dueLine(due)].filter(Boolean).join("\n") } : row;
    }),
    streams: rows("streams"),
    tasks: rows("tasks").map((row) => ({ ...row, dueAt: moved.get(String(row["id"])) ?? row["dueAt"] })),
    statusEvents: rows("status_events"),
    hardLinks: rows("hard_links"),
    softLinks: rows("soft_links"),
    notes: rows("notes"),
    tags: rows("tags"),
    cardTags: rows("card_tags"),
    savedFilters: [],
  });
  const saved = Object.fromEntries((old["settings"] ?? []).map((row) => [String(row["key"]), JSON.parse(String(row["value"]))]));
  return { workspace, settings: settingsSchema.parse({ ...DEFAULT_SETTINGS, ...saved }) };
}
