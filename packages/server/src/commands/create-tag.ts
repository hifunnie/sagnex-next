import type { Tag } from "@sagnex/domain";
import { openPlace, type RunCommand } from "./command.ts";
import { refuseSameName } from "./tags.ts";

export const createTag: RunCommand<"create-tag"> = (workspace, { id, name, color, cardId }, { now }) => {
  if (workspace.tags.some((tag) => tag.id === id)) return { workspace };
  if (cardId) openPlace(workspace, "card", cardId);
  refuseSameName(workspace, name, id);
  const tag: Tag = { id, name: name.trim(), color, createdAt: now, updatedAt: now, rev: 1 };
  const cardTags = cardId ? [...workspace.cardTags, { cardId, tagId: id, createdAt: now }] : workspace.cardTags;
  return { workspace: { ...workspace, tags: [...workspace.tags, tag], cardTags } };
};
