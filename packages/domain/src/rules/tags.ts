import { TAG_COLORS, type TagColor } from "../model/tag.ts";
import type { Tag, Workspace } from "../model/workspace.ts";
import { rowsWhere } from "./rows.ts";

export const byName = (a: { name: string }, b: { name: string }) => (a.name < b.name ? -1 : 1);

/** 一张卡片上的标签，按名称排。 */
export function tagsOf(ws: Pick<Workspace, "tags" | "cardTags">, cardId: string): Tag[] {
  const ids = new Set(rowsWhere(ws.cardTags, "cardId", cardId).map((row) => row.tagId));
  return ws.tags.filter((tag) => ids.has(tag.id)).toSorted(byName);
}

/** 新标签默认用现在用得最少的颜色。 */
export function nextTagColor(tags: readonly Pick<Tag, "color">[]): TagColor {
  const used = (color: TagColor) => tags.filter((tag) => tag.color === color).length;
  return TAG_COLORS.toSorted((a, b) => used(a) - used(b))[0] ?? TAG_COLORS[0];
}
