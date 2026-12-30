import { Refusal, runningTasks } from "@sagnex/domain";
import { openPlace, type RunCommand } from "./command.ts";
import { changeStatus } from "./status.ts";

/** 把一张卡片里正在进行的任务一起暂停。它们的记录带同一个 batchId，之后靠它一起恢复（卡片-6）。 */
export const pauseCard: RunCommand<"pause-card"> = (workspace, { id, desc }, context) => {
  openPlace(workspace, "card", id);
  const running = new Set(runningTasks(workspace, id));
  if (running.size === 0) throw new Refusal("这张卡片里没有正在进行的任务。");
  const change = { to: "paused", desc: desc?.trim() || null, batchId: context.newId() } as const;
  const tasks = workspace.tasks.filter((task) => running.has(task.id));
  return { workspace: tasks.reduce((ws, task) => changeStatus(ws, { task, ...change }, context), workspace) };
};
