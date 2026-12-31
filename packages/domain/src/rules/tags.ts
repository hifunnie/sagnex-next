import { TAG_COLORS, type TagColor } from "../model/tag.ts";
import type { NewTag } from "../commands/index.ts";
import type { Tag, Workspace } from "../model/workspace.ts";
import { rowsWhere } from "./rows.ts";
import { tagNamed } from "./tag-name.ts";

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

/** 新建卡片时选了哪些标签。added 是当场加的，还没有保存。 */
export interface TagPick {
  chosen: readonly string[];
  added: readonly NewTag[];
}

/** 按名称选上一个标签：已经有同名的就选它，没有才加新的（顶-4）。 */
export function pickTag(tags: readonly Tag[], pick: TagPick, id: string, text: string): TagPick {
  const name = text.trim();
  if (name === "") return pick;
  const all = [...tags, ...pick.added];
  const same = tagNamed(all, name);
  const chosen = [...new Set([...pick.chosen, same?.id ?? id])];
  return { chosen, added: same ? pick.added : [...pick.added, { id, name, color: nextTagColor(all) }] };
}

/** 保存时交上去的：选中的标签，和其中要新建的。选好以后，同名的可能刚在别处建了，已有的也可能删了。 */
export function pickedTags(tags: readonly Tag[], { chosen, added }: TagPick): { tagIds: string[]; newTags: NewTag[] } {
  const newTags = added.filter((tag) => chosen.includes(tag.id) && !tagNamed(tags, tag.name));
  const kept = [...tags, ...newTags].map((tag) => tag.id);
  const idOf = (id: string) => (kept.includes(id) ? id : tagNamed(tags, added.find((tag) => tag.id === id)?.name ?? "")?.id);
  return { tagIds: [...new Set(chosen.flatMap((id) => idOf(id) ?? []))], newTags };
}
