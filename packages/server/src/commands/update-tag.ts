import { replaceRow, type RunCommand, updateDated } from "./command.ts";
import { findTag, refuseSameName } from "./tags.ts";

export const updateTag: RunCommand<"update-tag"> = (workspace, { id, from, to }, { now }) => {
  const tag = findTag(workspace, id);
  const next = updateDated(tag, from, to, now);
  if (next === tag) return { workspace };
  refuseSameName(workspace, next.name, id);
  return { workspace: { ...workspace, tags: replaceRow(workspace.tags, next) } };
};
