import { type Card, createPlacer, findProblems, type Scope, type Stream, type Workspace } from "@sagnex/domain";
import { applyChanges, type Change, stillApplied } from "../storage/workspace-store.ts";

type Row = NonNullable<Change["after"]>;

/** 一行内容写在谁上面。标签和保存的筛选不属于哪张卡片。 */
function ownersOf(rows: Change["rows"], row: Row): [Scope, string][] {
  if ("taskId" in row) return [["task", row.taskId]];
  if ("fromTaskId" in row) return [["task", row.fromTaskId]];
  if ("targetId" in row) return [[row.targetType, row.targetId]];
  if ("fromType" in row) return [[row.fromType, row.fromId], [row.toType, row.toId]];
  if ("tagId" in row) return [["card", row.cardId]];
  const scope = ({ cards: "card", streams: "stream", tasks: "task" } as const)[rows as string];
  return scope && "id" in row ? [[scope, row.id]] : [];
}

/** 这一步本身就是归档或恢复。 */
const isArchiving = ({ rows, before, after }: Change) =>
  (rows === "cards" || rows === "streams") && before && after && (before as Card | Stream).archivedAt !== (after as Card | Stream).archivedAt;

/** 撤销会不会改到已归档的内容（归档-1）。 */
function touchesArchived(states: readonly Workspace[], changes: readonly Change[]): boolean {
  if (changes.some(isArchiving)) return false;
  // 删除内容、整理标签时顺带去掉的软关联和标签，跟着一起还原，不单独判断。
  const direct = changes.filter(({ rows }) => rows !== "softLinks" && rows !== "cardTags");
  const checked = direct.length > 0 ? direct : changes;
  const placers = states.map(createPlacer);
  return checked.some(({ rows, before, after }) =>
    [before, after].some((row) => row && ownersOf(rows, row).some(([type, id]) => placers.some((placeOf) => placeOf(type, id)?.archived))),
  );
}

/** 为什么不能把这些变化改回去。可以时为 null。back 是反过来的变化。 */
export function undoProblem(now: Workspace, changes: readonly Change[], back: readonly Change[]): string | null {
  if (!stillApplied(now, changes)) return "同一处之后又改过，不能撤销这一步了。";
  const undone = applyChanges(now, back);
  if (touchesArchived([now, undone], changes)) return "这里已经归档，请先恢复再撤销。";
  return findProblems(undone).length > 0 ? "之后又有别的内容用到了它，不能撤销这一步了。" : null;
}
