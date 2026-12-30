import type { RunCommand } from "./command.ts";

/**
 * 删除标签，只从卡片上取下，不影响卡片。
 * 保存的筛选里仍留着它，界面会显示“已删除的标签”，不会悄悄放宽条件。
 */
export const deleteTag: RunCommand<"delete-tag"> = (workspace, { id }) => {
  if (!workspace.tags.some((tag) => tag.id === id)) return { workspace };
  return {
    workspace: {
      ...workspace,
      tags: workspace.tags.filter((tag) => tag.id !== id),
      cardTags: workspace.cardTags.filter((row) => row.tagId !== id),
    },
  };
};
