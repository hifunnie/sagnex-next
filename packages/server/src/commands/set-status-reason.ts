import { Refusal } from "@sagnex/domain";
import { CHANGED_ELSEWHERE, openPlace, replaceRow, type RunCommand } from "./command.ts";

export const setStatusReason: RunCommand<"set-status-reason"> = (workspace, { eventId, from, to }) => {
  const event = workspace.statusEvents.find((row) => row.id === eventId);
  if (!event) throw new Refusal("这条状态记录已经不在了。");
  openPlace(workspace, "task", event.taskId);
  const desc = to?.trim() || null;
  if (event.desc === desc) return { workspace };
  if (event.desc !== from) throw new Refusal(CHANGED_ELSEWHERE);
  const next = { ...event, desc, rev: event.rev + 1 };
  return { workspace: { ...workspace, statusEvents: replaceRow(workspace.statusEvents, next) } };
};
