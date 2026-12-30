import type { RunCommand } from "./command.ts";

export const saveFilter: RunCommand<"save-filter"> = (workspace, { id, name, filter }, { now }) => {
  if (workspace.savedFilters.some((row) => row.id === id)) return { workspace };
  const saved = { id, name: name.trim(), filter, createdAt: now, updatedAt: now, rev: 1 };
  return { workspace: { ...workspace, savedFilters: [...workspace.savedFilters, saved] } };
};
