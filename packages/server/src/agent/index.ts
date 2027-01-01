import type { DatabaseSync } from "node:sqlite";
import { localDay, type Target, unfinishedBefore, type Workspace } from "@sagnex/domain";
import { type AgentInput, type AgentReadName, type AgentToolName, agentTools, type AgentWriteName, buildToday, listCards, lookAtCard, lookAtItem, lookBack, searchFor } from "@sagnex/domain/agent";
import type { Apply, createCommands } from "../commands/index.ts";
import { readSettings } from "../storage/settings-store.ts";
import { readWorkspace } from "../storage/workspace-store.ts";
import { WRITES } from "./writes.ts";

type Look<N extends AgentReadName> = (workspace: Workspace, input: AgentInput<N>, today: string, dueDays: number) => object;

const READS: { [N in AgentReadName]: Look<N> } = {
  today: (workspace, _, today, dueDays) => buildToday(workspace, today, dueDays),
  list_cards: listCards,
  search: searchFor,
  get_card: (workspace, { cardId }) => lookAtCard(workspace, cardId),
  get_history: lookBack,
};
const isRead = (name: AgentToolName): name is AgentReadName => Object.hasOwn(READS, name);

/** 改成进行中或已完成，但前面还有没做完的：不拦住，提醒一句（任务-4）。 */
function reminder(workspace: Workspace, { type, id }: Target): string | null {
  const row = type === "task" && workspace.tasks.find((task) => task.id === id);
  if (!row || row.status === "todo" || row.status === "paused") return null;
  const waiting = unfinishedBefore(workspace, id);
  return waiting.length > 0 ? `前面还有没做完的：${waiting.map((task) => task.title).join("、")}` : null;
}

/** 把任务移到别的任务流时断开了哪些先后，也说一声（连接-2）。用户自己要断开的不用说。 */
function cutLinks(before: Workspace, after: Workspace, name: AgentWriteName): string | null {
  if (name !== "link_tasks" && name !== "move_task") return null;
  const left = new Set(after.hardLinks.map((link) => `${link.fromTaskId} ${link.toTaskId}`));
  const titles = new Map(before.tasks.map((task) => [task.id, task.title]));
  const cut = before.hardLinks.filter((link) => !left.has(`${link.fromTaskId} ${link.toTaskId}`));
  return cut.length > 0 ? `断开了：${cut.map((link) => `${titles.get(link.fromTaskId)} → ${titles.get(link.toTaskId)}`).join("；")}` : null;
}

/** agent 的全部工具。by 是它这次连接的编号，撤销时用来认出哪些是它做的。 */
export function createAgentTools(db: DatabaseSync, commands: ReturnType<typeof createCommands>) {
  const write = (by: string, name: AgentWriteName, input: AgentInput<AgentWriteName>) => {
    let target: Target | null = null;
    let cut: string | null = null;
    const undo = commands.compose(by, (before, apply: Apply) => {
      // 名称和内容来自同一份定义，这里只是告诉类型检查两者配得上。
      const written = (WRITES[name] as (ws: Workspace, input: AgentInput<AgentWriteName>, apply: Apply) => { workspace: Workspace; target: Target })(before, input, apply);
      target = written.target;
      cut = cutLinks(before, written.workspace, name);
      return written.workspace;
    });
    const after = readWorkspace(db);
    const shown = target as unknown as Target;
    return { changed: undo !== null, now: lookAtItem(after, shown), reminder: undo === null ? null : (cut ?? reminder(after, shown)) };
  };

  return (by: string, name: AgentToolName, body: unknown): { changed: boolean; result: object } => {
    const input = agentTools[name].input.parse(body);
    if (name === "undo") {
      commands.undoLatest(by);
      return { changed: true, result: { undone: true } };
    }
    if (isRead(name)) {
      const look = READS[name] as (workspace: Workspace, input: unknown, today: string, dueDays: number) => object;
      return { changed: false, result: look(readWorkspace(db), input, localDay(new Date()), readSettings(db).dueDays) };
    }
    const result = write(by, name, input as AgentInput<AgentWriteName>);
    return { changed: result.changed, result };
  };
}
