import { Refusal } from "@sagnex/domain";
import { replaceRow, type RunCommand, updateDated } from "./command.ts";

export const renameFilter: RunCommand<"rename-filter"> = (workspace, { id, from, to }, { now }) => {
  const saved = workspace.savedFilters.find((row) => row.id === id);
  if (!saved) throw new Refusal("这个筛选已经不在了。");
  const next = updateDated(saved, { name: from }, { name: to }, now);
  return { workspace: { ...workspace, savedFilters: replaceRow(workspace.savedFilters, next) } };
};
