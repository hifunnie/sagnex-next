import { Refusal } from "@sagnex/domain";
import { CHANGED_ELSEWHERE, openPlace, type RunCommand } from "./command.ts";

export const deleteNote: RunCommand<"delete-note"> = (workspace, { id, rev }) => {
  const note = workspace.notes.find((row) => row.id === id);
  if (!note) return { workspace };
  if (note.rev !== rev) throw new Refusal(CHANGED_ELSEWHERE);
  openPlace(workspace, note.targetType, note.targetId);
  return { workspace: { ...workspace, notes: workspace.notes.filter((row) => row !== note) } };
};
