import type { RunCommand } from "./command.ts";

export const deleteFilter: RunCommand<"delete-filter"> = (workspace, { id }) => {
  const savedFilters = workspace.savedFilters.filter((row) => row.id !== id);
  return { workspace: savedFilters.length < workspace.savedFilters.length ? { ...workspace, savedFilters } : workspace };
};
