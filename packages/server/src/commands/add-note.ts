import type { Note } from "@sagnex/domain";
import { openPlace, type RunCommand } from "./command.ts";

export const addNote: RunCommand<"add-note"> = (workspace, { id, targetType, targetId, content }, { now }) => {
  // 编号由界面生成。重复提交时，只会写入一次。
  if (workspace.notes.some((note) => note.id === id)) return { workspace };
  openPlace(workspace, targetType, targetId);
  const note: Note = {
    id,
    targetType,
    targetId,
    content: content.trim(),
    createdAt: now,
    updatedAt: null,
    rev: 1,
  };
  return { workspace: { ...workspace, notes: [...workspace.notes, note] } };
};
