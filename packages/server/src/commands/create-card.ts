import { type Card, Refusal } from "@sagnex/domain";
import type { RunCommand } from "./command.ts";
import { createTag } from "./create-tag.ts";

export const createCard: RunCommand<"create-card"> = (before, { tagIds, newTags, ...input }, context) => {
  const { now } = context;
  if (before.cards.some((card) => card.id === input.id)) return { workspace: before };
  const workspace = newTags.reduce((ws, tag) => createTag(ws, { ...tag, cardId: null }, context).workspace, before);
  if (!tagIds.every((id) => workspace.tags.some((tag) => tag.id === id))) throw new Refusal("选的标签已经不在了。");
  const card: Card = {
    ...input,
    title: input.title.trim(),
    description: input.description?.trim() || null,
    archivedAt: null,
    createdAt: now,
    updatedAt: now,
    rev: 1,
  };
  const cardTags = [...new Set(tagIds)].map((tagId) => ({ cardId: card.id, tagId, createdAt: now }));
  return { workspace: { ...workspace, cards: [...workspace.cards, card], cardTags: [...workspace.cardTags, ...cardTags] } };
};
