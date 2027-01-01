import { settingsSchema } from "../model/settings.ts";
import {
  cardSchema,
  hardLinkSchema,
  noteSchema,
  savedFilterSchema,
  softLinkSchema,
  statusEventSchema,
  streamSchema,
  tagSchema,
  taskSchema,
} from "../model/workspace.ts";
import { z } from "../model/zod.ts";

const taskFields = taskSchema.pick({ title: true, description: true, priority: true, dueAt: true });
const streamFields = streamSchema.pick({ title: true, description: true });
const cardFields = cardSchema.pick({ title: true, description: true });
const tagFields = tagSchema.pick({ name: true, color: true });
const id = taskSchema.shape.id;
const newTag = tagFields.extend({ id });

/** 原来那条任务流空了，留着还是一起删除（流-8） */
const emptied = z.enum(["keep", "delete"]).default("keep");

/** 新任务放在哪里：直接挂在任务流下面、接在某个任务后面或前面。 */
const taskPlace = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("in-stream"), streamId: id }),
  z.object({ kind: z.literal("after"), taskId: id }),
  z.object({ kind: z.literal("before"), taskId: id }),
]);

/**
 * 每种操作要提交的内容。界面和服务共用这一份，改了一边另一边会报错。
 * 具体怎么执行见 server/commands 里的同名文件。
 */
export const commandInputs = {
  "add-note": noteSchema.pick({ id: true, targetType: true, targetId: true, content: true }),
  "update-note": z.object({ id, from: noteSchema.shape.content, to: noteSchema.shape.content }),
  "delete-note": noteSchema.pick({ id: true, rev: true }),
  /** note：顺手写的一条备注（任务-1） */
  "create-task": taskFields.extend({ id, status: z.enum(["todo", "in_progress"]), place: taskPlace, note: noteSchema.shape.content.nullable().default(null) }),
  /** from 是界面上看到的旧内容，和现在的不一致说明别处改过，会被拒绝 */
  "update-task": z.object({ id, from: taskFields.partial(), to: taskFields.partial() }),
  /** rest：前面和后面都有任务时，接上还是断开（任务-6） */
  "delete-task": z.object({ id, rest: z.enum(["join", "cut"]).default("join") }),
  /** desc 是为什么改，和状态一起写下，之后不能改（记录-2） */
  "set-task-status": z.object({ id, from: taskSchema.shape.status, to: taskSchema.shape.status, desc: statusEventSchema.shape.desc.default(null) }),
  /** 后一步在别的任务流里时，它和它后面的移过来（连接-2）。emptied 同 move-task */
  "link-tasks": hardLinkSchema.pick({ fromTaskId: true, toTaskId: true, description: true }).extend({ emptied }),
  /** 把整条任务流 streamId 接到任务后面，streamId 不再存在（连接-6） */
  "attach-stream": z.object({ taskId: id, streamId: id, description: hardLinkSchema.shape.description }),
  /** 改先后的说明（连接-5） */
  "update-link": z.object({ fromTaskId: id, toTaskId: id, from: hardLinkSchema.shape.description, to: hardLinkSchema.shape.description }),
  "unlink-tasks": z.object({ fromTaskId: id, toTaskId: id }),
  /** 名称必填。可以同时写几个任务，它们之间没有先后（流-1） */
  "create-stream": streamFields.extend({ id, cardId: id, title: taskFields.shape.title, tasks: z.array(taskFields.pick({ title: true }).extend({ id })).default([]) }),
  "update-stream": z.object({ id, from: streamFields.partial(), to: streamFields.partial() }),
  /** 把 id 并入 intoId，id 不再存在（流-4） */
  "merge-streams": z.object({ id, intoId: id }),
  /** 把任务和跟它连在一起的，移到一条新的任务流 id（流-5） */
  "split-stream": z.object({ id, taskId: id, title: taskFields.shape.title }),
  /** 把任务和它后面的，移到已有的任务流 streamId（流-8） */
  "move-task": z.object({ id, streamId: id, emptied }),
  "delete-stream": z.object({ id }),
  /** newTags 是当场新建的标签，和卡片一起保存；要贴上的都写在 tagIds 里（顶-4） */
  "create-card": cardFields.extend({ id, tagIds: z.array(id), newTags: z.array(newTag).default([]) }),
  "update-card": z.object({ id, from: cardFields.partial(), to: cardFields.partial() }),
  "delete-card": z.object({ id }),
  /** 归档或恢复一张卡片、一条任务流 */
  "set-archived": z.object({ type: z.enum(["card", "stream"]), id, archived: z.boolean() }),
  /** 把卡片里正在进行的任务一起暂停，之后可以一起恢复 */
  "pause-card": z.object({ id, desc: statusEventSchema.shape.desc }),
  "resume-card": z.object({ id }),
  "add-soft-link": softLinkSchema.pick({ id: true, fromType: true, fromId: true, toType: true, toId: true, description: true }),
  "update-soft-link": z.object({ id, from: softLinkSchema.shape.description, to: softLinkSchema.shape.description }),
  "delete-soft-link": z.object({ id }),
  /** 写了 cardId 时，同时贴到这张卡片上 */
  "create-tag": newTag.extend({ cardId: id.nullable() }),
  "update-tag": z.object({ id, from: tagFields.partial(), to: tagFields.partial() }),
  "delete-tag": z.object({ id }),
  /** 把 id 并入 intoId，id 不再存在 */
  "merge-tags": z.object({ id, intoId: id }),
  "tag-card": z.object({ cardId: id, tagId: id, on: z.boolean() }),
  "save-filter": savedFilterSchema.pick({ id: true, name: true, filter: true }),
  "rename-filter": z.object({ id, from: z.string(), to: savedFilterSchema.shape.name }),
  "delete-filter": z.object({ id }),
  /** 撤销一步。id 由服务在执行时给出，为 null 表示最近的一步（补-1） */
  undo: z.object({ id: id.nullable() }),
  "change-settings": settingsSchema.partial(),
};

export type CommandName = keyof typeof commandInputs;
export type CommandInput<N extends CommandName> = z.input<(typeof commandInputs)[N]>;

/** 检查过的内容，没写的已经用默认值补上。 */
export type CheckedInput<N extends CommandName> = z.output<(typeof commandInputs)[N]>;

export type TaskPlace = z.infer<typeof taskPlace>;
export type NewTag = z.infer<typeof newTag>;
export type TaskFields = z.infer<typeof taskFields>;
export type CardFields = z.infer<typeof cardFields>;
export type StreamFields = z.infer<typeof streamFields>;

/** 任意一种操作。撤销也是一种操作。 */
export type AnyCommand = { [N in CommandName]: { name: N; input: CommandInput<N> } }[CommandName];
