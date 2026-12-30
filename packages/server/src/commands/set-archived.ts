import { Refusal } from "@sagnex/domain";
import { replaceRow, type RunCommand } from "./command.ts";

/** 归档或恢复。恢复卡片时，之前单独归档的任务流仍然是归档的。 */
export const setArchived: RunCommand<"set-archived"> = (workspace, { type, id, archived }, { now }) => {
  const change = <T extends { archivedAt: string | null; rev: number; updatedAt: string }>(row: T): T =>
    (row.archivedAt !== null) === archived ? row : { ...row, archivedAt: archived ? now : null, updatedAt: now, rev: row.rev + 1 };

  if (type === "card") {
    const card = workspace.cards.find((row) => row.id === id);
    if (!card) throw new Refusal("这张卡片已经不在了。");
    return { workspace: { ...workspace, cards: replaceRow(workspace.cards, change(card)) } };
  }
  const stream = workspace.streams.find((row) => row.id === id);
  if (!stream) throw new Refusal("这条任务流已经不在了。");
  const card = workspace.cards.find((row) => row.id === stream.cardId);
  if (card?.archivedAt) throw new Refusal("所在的卡片已归档，请先恢复卡片。");
  return { workspace: { ...workspace, streams: replaceRow(workspace.streams, change(stream)) } };
};
