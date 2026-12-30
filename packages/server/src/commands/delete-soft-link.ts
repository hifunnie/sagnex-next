import { linkEnds } from "@sagnex/domain";
import { openPlace, type RunCommand } from "./command.ts";

export const deleteSoftLink: RunCommand<"delete-soft-link"> = (workspace, { id }) => {
  const link = workspace.softLinks.find((row) => row.id === id);
  if (!link) return { workspace };
  for (const end of linkEnds(link)) openPlace(workspace, end.type, end.id);
  return { workspace: { ...workspace, softLinks: workspace.softLinks.filter((row) => row !== link) } };
};
