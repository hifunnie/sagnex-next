import { randomUUID } from "node:crypto";
import { nextTagColor, placeOf, Refusal, type Scope, softLinkBetween, tagNamed, type Target, type Workspace } from "@sagnex/domain";
import type { AgentInput, AgentWriteName } from "@sagnex/domain/agent";
import type { Apply } from "../commands/index.ts";
import { addToStream, buildStream, newTask } from "./build-streams.ts";

interface Written {
  workspace: Workspace;
  /** 改的是哪一项，做完告诉 agent 它现在的样子 */
  target: Target;
}
type Write<N extends AgentWriteName> = (workspace: Workspace, input: AgentInput<N>, apply: Apply) => Written;

function rowOf<T extends { id: string }>(rows: readonly T[], id: string): T {
  const row = rows.find((candidate) => candidate.id === id);
  if (!row) throw new Refusal("要修改的内容已经不在了。");
  return row;
}

/** 按看到时的版本号改几项内容（接口-21）。 */
function edits<T extends { id: string; rev: number }>(rows: readonly T[], { id, rev, ...to }: { id: string; rev: number }) {
  const row = rowOf(rows, id);
  if (row.rev !== rev) throw new Refusal("你看过之后，这里又改过了。请重新看一次卡片详情再改。");
  const given = Object.fromEntries(Object.entries(to).filter(([, value]) => value !== undefined));
  if (Object.keys(given).length === 0) throw new Refusal("没有写要改什么。");
  return { id, from: Object.fromEntries(Object.keys(given).map((field) => [field, row[field as keyof T]])), to: given };
}

/** 按名称贴标签，没有就新建。 */
function tagByName(workspace: Workspace, apply: Apply, cardId: string, name: string): Workspace {
  const tag = tagNamed(workspace.tags, name);
  if (tag) return apply(workspace, "tag-card", { cardId, tagId: tag.id, on: true });
  return apply(workspace, "create-tag", { id: randomUUID(), name, color: nextTagColor(workspace.tags), cardId });
}

const card = (id: string): Target => ({ type: "card", id });
const stream = (id: string): Target => ({ type: "stream", id });
const task = (id: string): Target => ({ type: "task", id });

/** 每个工具怎么由现有操作拼成。 */
export const WRITES: { [N in AgentWriteName]: Write<N> } = {
  create_card: (workspace, { title, description, tags, streams }, apply) => {
    const id = randomUUID();
    const made = apply(workspace, "create-card", { id, title, description: description ?? null, tagIds: [] });
    const tagged = tags.reduce((ws, name) => tagByName(ws, apply, id, name), made);
    return { workspace: streams.reduce((ws, plan) => buildStream(ws, apply, id, plan), tagged), target: card(id) };
  },
  add_tasks: (workspace, { cardId, streams }, apply) => ({
    workspace: streams.reduce((ws, plan) => buildStream(ws, apply, cardId, plan), workspace),
    target: card(cardId),
  }),
  add_to_stream: (workspace, { streamId, tasks }, apply) => ({ workspace: addToStream(workspace, apply, streamId, tasks), target: stream(streamId) }),
  insert_task: (workspace, { position, taskId, ...plan }, apply) => {
    const row = newTask(plan);
    return { workspace: apply(workspace, "create-task", { ...row, place: { kind: position, taskId } }), target: task(row.id) };
  },
  update_card: (workspace, input, apply) => ({ workspace: apply(workspace, "update-card", edits(workspace.cards, input)), target: card(input.id) }),
  update_stream: (workspace, input, apply) => ({ workspace: apply(workspace, "update-stream", edits(workspace.streams, input)), target: stream(input.id) }),
  combine_streams: (workspace, { streamId, intoId }, apply) => ({ workspace: apply(workspace, "merge-streams", { id: streamId, intoId }), target: stream(intoId) }),
  attach_stream: (workspace, { taskId, streamId, reason }, apply) => ({
    workspace: apply(workspace, "attach-stream", { taskId, streamId, description: reason ?? null }),
    target: cardOf(workspace, "task", taskId),
  }),
  split_stream: (workspace, { taskId, title }, apply) => {
    const id = randomUUID();
    return { workspace: apply(workspace, "split-stream", { id, taskId, title }), target: stream(id) };
  },
  move_task: (workspace, { taskId, streamId }, apply) => ({ workspace: apply(workspace, "move-task", { id: taskId, streamId }), target: stream(streamId) }),
  update_task: (workspace, input, apply) => ({ workspace: apply(workspace, "update-task", edits(workspace.tasks, input)), target: task(input.id) }),
  set_task_status: (workspace, { id, status, reason }, apply) => ({
    workspace: apply(workspace, "set-task-status", { id, from: rowOf(workspace.tasks, id).status, to: status, desc: reason ?? null }),
    target: task(id),
  }),
  add_note: (workspace, { type, id, content }, apply) => ({
    workspace: apply(workspace, "add-note", { id: randomUUID(), targetType: type, targetId: id, content }),
    target: { type, id },
  }),
  link_tasks: (workspace, { beforeId, afterId, reason }, apply) => {
    // 原来有软关联的，说明留下来（连接-5）。
    const description = reason ?? softLinkBetween(workspace, task(beforeId), task(afterId))?.description ?? null;
    return { workspace: apply(workspace, "link-tasks", { fromTaskId: beforeId, toTaskId: afterId, description }), target: cardOf(workspace, "task", afterId) };
  },
  unlink_tasks: (workspace, { beforeId, afterId }, apply) => {
    const linked = workspace.hardLinks.some((link) => link.fromTaskId === beforeId && link.toTaskId === afterId);
    if (!linked) throw new Refusal("这两个任务之间没有直接的先后。");
    return { workspace: apply(workspace, "unlink-tasks", { fromTaskId: beforeId, toTaskId: afterId }), target: cardOf(workspace, "task", afterId) };
  },
  relate: (workspace, { a, b, reason }, apply) => ({
    workspace: apply(workspace, "add-soft-link", { id: randomUUID(), fromType: a.type, fromId: a.id, toType: b.type, toId: b.id, description: reason ?? null }),
    target: a,
  }),
  tag_card: (workspace, { cardId, tag: name, on }, apply) => {
    if (on) return { workspace: tagByName(workspace, apply, cardId, name), target: card(cardId) };
    const tag = tagNamed(workspace.tags, name);
    if (!tag) throw new Refusal(`没有“${name}”这个标签。`);
    return { workspace: apply(workspace, "tag-card", { cardId, tagId: tag.id, on: false }), target: card(cardId) };
  },
  pause_card: (workspace, { cardId, reason }, apply) => ({ workspace: apply(workspace, "pause-card", { id: cardId, desc: reason ?? null }), target: card(cardId) }),
  resume_card: (workspace, { cardId }, apply) => ({ workspace: apply(workspace, "resume-card", { id: cardId }), target: card(cardId) }),
  set_archived: (workspace, input, apply) => ({ workspace: apply(workspace, "set-archived", input), target: { type: input.type, id: input.id } }),
};

function cardOf(workspace: Workspace, type: Scope, id: string): Target {
  const place = placeOf(workspace, type, id);
  if (!place) throw new Refusal("要修改的内容已经不在了。");
  return card(place.card.id);
}
