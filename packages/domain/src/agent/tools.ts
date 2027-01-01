import { PRIORITIES, TASK_STATUSES } from "../model/task.ts";
import { cardSchema, hardLinkSchema, noteSchema, softLinkSchema, statusEventSchema, streamSchema, taskSchema } from "../model/workspace.ts";
import { z } from "../model/zod.ts";

const id = taskSchema.shape.id;
const title = taskSchema.shape.title;
const description = z.string().nullable().describe("说明，写 null 表示清空");
const day = z.iso.date().describe("日期，例如 2027-01-06");
const reason = statusEventSchema.shape.desc.unwrap().describe("原因，不超过 140 个字");
const rev = taskSchema.shape.rev.describe("看到这一项时的 rev，之后有人改过就会拒绝");
const scope = noteSchema.shape.targetType.describe("card 卡片、stream 任务流、task 任务");

const taskPlan = z.strictObject({
  key: z.string().min(1).optional().describe("代号，只在这一次里用，给后面的任务的 after 引用"),
  title,
  description: z.string().optional(),
  priority: z.enum(PRIORITIES).default("normal"),
  dueAt: day.optional().describe("截止日期，例如 2027-01-06"),
  status: z.enum(["todo", "in_progress"]).default("todo"),
  after: z.array(z.string()).optional().describe("接在哪几个代号后面，要写在它们之后。不写就接在上一个任务后面；写 [] 表示没有前一步，直接挂在任务流下面"),
});
const streamPlan = z.strictObject({
  title: title.describe("任务流的名称"),
  description: z.string().optional(),
  tasks: z.array(taskPlan).default([]).describe("按先后写，可以先空着"),
});
export type StreamPlan = z.output<typeof streamPlan>;

/** read 只看；write 日常修改，直接做；ask 影响大，先问用户。 */
type Kind = "read" | "write" | "ask";
const tool = <T extends z.ZodType>(kind: Kind, name: string, about: string, input: T) => ({ kind, title: name, about, input });
const none = z.strictObject({});

const linkReason = hardLinkSchema.shape.description.unwrap().unwrap().optional().describe("为什么要先做前一个，不超过 140 个字");

/** agent 能用的全部工具。服务和 MCP 小程序共用这一份，规则见 docs/05。 */
export const agentTools = {
  today: tool("read", "今日近况", "今天该关注什么：进行中的、接下来能开始的、已暂停的和原因、逾期和快到期的、昨天和今天做完的、很久没动的。问近况或安排今天时先用它。", none),
  list_cards: tool(
    "read",
    "全部卡片",
    "列出卡片的名称、状态、进度和标签。默认不含已归档的。",
    z.strictObject({
      statuses: z.array(z.enum(TASK_STATUSES)).default([]).describe("只看这些状态，不写就是全部"),
      tags: z.array(z.string()).default([]).describe("只看有其中任一标签的，写标签名称"),
      archived: z.boolean().default(false).describe("true 表示只看已归档的"),
    }),
  ),
  search: tool("read", "搜索", "按文字找卡片、任务流、任务和备注，包括已归档的。几个词用空格隔开，要都出现。", z.strictObject({ query: z.string().min(1) })),
  get_card: tool("read", "卡片详情", "一张卡片的全部内容和编号、rev。修改之前先看它。", z.strictObject({ cardId: id })),
  get_history: tool(
    "read",
    "发生过的事",
    "一段日期里改过的状态和写过的备注，从早到晚。适合写日报、周报。",
    z.strictObject({ from: day.optional().describe("从哪天，不写就是 7 天前"), to: day.optional().describe("到哪天，不写就是今天") }),
  ),
  create_card: tool(
    "write",
    "新建卡片",
    "新建一张卡片，可以连同任务流和任务一次建好整个计划，撤销时也是一步。没有的标签会新建。",
    z.strictObject({ title: cardSchema.shape.title, description: z.string().optional(), tags: z.array(z.string()).default([]).describe("标签名称"), streams: z.array(streamPlan).default([]) }),
  ),
  add_tasks: tool("write", "加任务流和任务", "在已有的卡片里新加一条或几条任务流。要加到已有的任务流里，用 add_to_stream 或 insert_task。", z.strictObject({ cardId: id, streams: z.array(streamPlan).min(1) })),
  add_to_stream: tool(
    "write",
    "往任务流里加任务",
    "在已有的任务流里加几个任务。和里面原有的任务没有先后，直接挂在任务流下面；这次加的几个之间的先后写法和建计划时一样。",
    z.strictObject({ streamId: id, tasks: z.array(taskPlan).min(1) }),
  ),
  insert_task: tool(
    "write",
    "插入任务",
    "在一个已有任务的后面或前面加一个任务。",
    taskPlan.omit({ key: true, after: true }).extend({ position: z.enum(["after", "before"]), taskId: id }),
  ),
  update_card: tool("write", "改卡片", "改卡片的名称或说明，只写要改的。", z.strictObject({ id, rev, title: title.optional(), description: description.optional() })),
  update_stream: tool("write", "改任务流", "改任务流的名称或说明，只写要改的。", z.strictObject({ id, rev, title: streamSchema.shape.title.optional(), description: description.optional() })),
  combine_streams: tool("write", "并入任务流", "把 streamId 的任务都移到同一张卡片的 intoId 里，原来的先后不变，不另外排先后。streamId 不再存在，写过的内容转给 intoId。适合把没有先后的任务放到一起。", z.strictObject({ streamId: id, intoId: id })),
  attach_stream: tool(
    "write",
    "整条接到任务后面",
    "把同一张卡片的任务流 streamId 整条接到 taskId 后面：它的任务移过来，第一批都排在 taskId 之后。streamId 不再存在，写过的内容转给 taskId。",
    z.strictObject({ taskId: id, streamId: id, reason: linkReason }),
  ),
  split_stream: tool("write", "单独成一条任务流", "把一个任务和跟它连在一起的任务移到一条新的任务流。整条都连在一起时不能拆，要先取消先后。", z.strictObject({ taskId: id, title })),
  move_task: tool(
    "write",
    "移到另一条任务流",
    "把一个任务和它后面的全部任务移到同一张卡片的另一条任务流，不另外排先后。留在原处的前一步会断开。原来那条空了也会留着，什么都没写的才自动消失。",
    z.strictObject({ taskId: id, streamId: id }),
  ),
  update_task: tool(
    "write",
    "改任务",
    "改任务的名称、说明、优先级或截止日期，只写要改的。",
    z.strictObject({ id, rev, title: title.optional(), description: description.optional(), priority: z.enum(PRIORITIES).optional(), dueAt: day.nullable().optional().describe("截止日期，写 null 表示去掉") }),
  ),
  set_task_status: tool("write", "改任务状态", "todo 待开始、in_progress 进行中、paused 已暂停、done 已完成。用户说过原因时一起写上。", z.strictObject({ id, status: z.enum(TASK_STATUSES), reason: reason.optional() })),
  add_note: tool("write", "写备注", "给卡片、任务流或任务写一条备注。", z.strictObject({ type: scope, id, content: noteSchema.shape.content })),
  link_tasks: tool("write", "排先后", "同一张卡片里，先做 beforeId，再做 afterId。afterId 在别的任务流里时，它和它后面的任务会移到 beforeId 这条，留在原处的前一步会断开；只想放到一起、没有先后时用 move_task。", z.strictObject({ beforeId: id, afterId: id, reason: linkReason })),
  unlink_tasks: tool("write", "取消先后", "取消两个任务的先后，它们仍在同一条任务流里。", z.strictObject({ beforeId: id, afterId: id })),
  relate: tool(
    "write",
    "建关联",
    "表示两项内容有关，没有方向，可以跨卡片。",
    z.strictObject({ a: z.strictObject({ type: scope, id }), b: z.strictObject({ type: scope, id }), reason: softLinkSchema.shape.description.unwrap().optional().describe("为什么有关，不超过 140 个字") }),
  ),
  tag_card: tool("write", "贴标签", "按名称给卡片贴上或取下标签。贴的标签还没有时会新建。", z.strictObject({ cardId: id, tag: z.string().min(1), on: z.boolean() })),
  pause_card: tool("write", "暂停整张卡片", "把卡片里进行中的任务一起暂停，之后可以一起恢复。", z.strictObject({ cardId: id, reason: reason.optional() })),
  resume_card: tool("write", "恢复整张卡片", "恢复上次一起暂停的任务。", z.strictObject({ cardId: id })),
  set_archived: tool("ask", "归档或取消归档", "归档后不在各页显示，也不能修改，可以取消归档。先问用户再归档。", z.strictObject({ type: z.enum(["card", "stream"]), id, archived: z.boolean() })),
  undo: tool("write", "撤销", "撤销你在这次连接里最近做的一步。不会动用户自己做的。", none),
};

export type AgentToolName = keyof typeof agentTools;
export type AgentInput<N extends AgentToolName> = z.output<(typeof agentTools)[N]["input"]>;
/** 只看不改的工具。 */
export type AgentReadName = "today" | "list_cards" | "search" | "get_card" | "get_history";
export type AgentWriteName = Exclude<AgentToolName, AgentReadName | "undo">;

export const isAgentTool = (name: string): name is AgentToolName => Object.hasOwn(agentTools, name);
