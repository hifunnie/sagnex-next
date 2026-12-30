import { linkEnds, Refusal } from "@sagnex/domain";
import { openPlace, replaceRow, type RunCommand, updateDated } from "./command.ts";

export const updateSoftLink: RunCommand<"update-soft-link"> = (workspace, { id, from, to }, { now }) => {
  const link = workspace.softLinks.find((row) => row.id === id);
  if (!link) throw new Refusal("这个关联已经不在了。");
  for (const end of linkEnds(link)) openPlace(workspace, end.type, end.id);
  const next = updateDated(link, { description: from }, { description: to }, now);
  return { workspace: { ...workspace, softLinks: replaceRow(workspace.softLinks, next) } };
};
