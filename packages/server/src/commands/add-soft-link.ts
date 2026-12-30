import { Refusal, type SoftLink, softLinkProblem } from "@sagnex/domain";
import type { RunCommand } from "./command.ts";

export const addSoftLink: RunCommand<"add-soft-link"> = (workspace, input, { now }) => {
  if (workspace.softLinks.some((link) => link.id === input.id)) return { workspace };
  const { fromType, fromId, toType, toId } = input;
  const problem = softLinkProblem(workspace, { type: fromType, id: fromId }, { type: toType, id: toId });
  if (problem) throw new Refusal(problem);
  const link: SoftLink = { ...input, description: input.description?.trim() || null, createdAt: now, updatedAt: now, rev: 1 };
  return { workspace: { ...workspace, softLinks: [...workspace.softLinks, link] } };
};
