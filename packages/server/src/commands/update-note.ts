import { Refusal } from "@sagnex/domain";
import { openPlace, replaceRow, type RunCommand, updateRow } from "./command.ts";

/** 修改备注。写下的时间不变，另外记下修改时间（备注-2）。 */
export const updateNote: RunCommand<"update-note"> = (workspace, { id, from, to }, { now }) => {
  const note = workspace.notes.find((row) => row.id === id);
  if (!note) throw new Refusal("这条备注已经不在了。");
  openPlace(workspace, note.targetType, note.targetId);
  const next = updateRow(note, { content: from }, { content: to });
  return { workspace: next === note ? workspace : { ...workspace, notes: replaceRow(workspace.notes, { ...next, updatedAt: now }) } };
};
