import { Refusal } from "@sagnex/domain";
import { CHANGED_ELSEWHERE, openPlace, type RunCommand } from "./command.ts";

/** 改先后的说明，从任意一端都可以（连接-5）。 */
export const updateLink: RunCommand<"update-link"> = (workspace, { fromTaskId, toTaskId, from, to }) => {
  const link = workspace.hardLinks.find((row) => row.fromTaskId === fromTaskId && row.toTaskId === toTaskId);
  if (!link) throw new Refusal("这个先后已经不在了。");
  openPlace(workspace, "task", fromTaskId);
  const description = to?.trim() || null;
  if (link.description === description) return { workspace };
  if (link.description !== from) throw new Refusal(CHANGED_ELSEWHERE);
  return { workspace: { ...workspace, hardLinks: workspace.hardLinks.map((row) => (row === link ? { ...link, description } : row)) } };
};
