import { openPlace, replaceRow, type RunCommand, updateDated } from "./command.ts";

export const updateCard: RunCommand<"update-card"> = (workspace, { id, from, to }, { now }) => {
  const { card } = openPlace(workspace, "card", id);
  return { workspace: { ...workspace, cards: replaceRow(workspace.cards, updateDated(card, from, to, now)) } };
};
