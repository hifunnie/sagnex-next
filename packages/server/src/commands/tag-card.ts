import { openPlace, type RunCommand } from "./command.ts";
import { findTag } from "./tags.ts";

/** 给卡片贴上或取下标签。 */
export const tagCard: RunCommand<"tag-card"> = (workspace, { cardId, tagId, on }, { now }) => {
  openPlace(workspace, "card", cardId);
  findTag(workspace, tagId);
  const others = workspace.cardTags.filter((row) => row.cardId !== cardId || row.tagId !== tagId);
  if (others.length < workspace.cardTags.length === on) return { workspace };
  return { workspace: { ...workspace, cardTags: on ? [...others, { cardId, tagId, createdAt: now }] : others } };
};
