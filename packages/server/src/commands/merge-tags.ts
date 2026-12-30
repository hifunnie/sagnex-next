import { Refusal } from "@sagnex/domain";
import type { RunCommand } from "./command.ts";
import { findTag } from "./tags.ts";

/** 把一个标签并入另一个：卡片和保存的筛选都改用后者。 */
export const mergeTags: RunCommand<"merge-tags"> = (workspace, { id, intoId }, { now }) => {
  if (id === intoId) throw new Refusal("不能合并到自己。");
  findTag(workspace, id);
  findTag(workspace, intoId);
  const already = new Set(workspace.cardTags.filter((row) => row.tagId === intoId).map((row) => row.cardId));
  return {
    workspace: {
      ...workspace,
      tags: workspace.tags.filter((tag) => tag.id !== id),
      cardTags: workspace.cardTags.flatMap((row) => {
        if (row.tagId !== id) return [row];
        return already.has(row.cardId) ? [] : [{ ...row, tagId: intoId }];
      }),
      savedFilters: workspace.savedFilters.map((row) => {
        if (!row.filter.tagIds.includes(id)) return row;
        const tagIds = [...new Set(row.filter.tagIds.map((tagId) => (tagId === id ? intoId : tagId)))];
        return { ...row, filter: { ...row.filter, tagIds }, updatedAt: now, rev: row.rev + 1 };
      }),
    },
  };
};
