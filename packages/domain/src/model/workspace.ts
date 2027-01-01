import { z } from "./zod.ts";
import { filterSchema } from "./filter.ts";
import { TAG_COLORS } from "./tag.ts";
import { PRIORITIES, TASK_STATUSES } from "./task.ts";

const MAX_REASON_LENGTH = 140;

const id = z.string().min(1);
/** 时刻：UTC，带毫秒，例如 2026-12-30T08:00:00.000Z */
const instant = z.iso.datetime({ precision: 3 });
/** 只有年月日，例如 2027-01-06 */
const day = z.iso.date();
const filledText = z.string().refine((text) => text.trim() !== "", "不能为空");
const reason = z.string().refine((text) => Array.from(text).length <= MAX_REASON_LENGTH, `不能超过 ${MAX_REASON_LENGTH} 个字`);
const rev = z.int().min(1);
const status = z.enum(TASK_STATUSES);
const scope = z.enum(["card", "stream", "task"]);

export const cardSchema = z.object({
  id,
  title: filledText,
  description: z.string().nullable(),
  archivedAt: instant.nullable(),
  createdAt: instant,
  updatedAt: instant,
  rev,
});

export const streamSchema = z.object({
  id,
  cardId: id,
  title: z.string().nullable(),
  description: z.string().nullable(),
  archivedAt: instant.nullable(),
  createdAt: instant,
  updatedAt: instant,
  rev,
});

export const taskSchema = z.object({
  id,
  streamId: id,
  title: filledText,
  description: z.string().nullable(),
  status,
  priority: z.enum(PRIORITIES),
  dueAt: day.nullable(),
  completedAt: instant.nullable(),
  createdAt: instant,
  updatedAt: instant,
  rev,
});

/** 一次状态变化。seq 是同一个任务里的第几次，从 1 开始。 */
export const statusEventSchema = z.object({
  id,
  taskId: id,
  seq: z.int().min(1),
  fromStatus: status,
  toStatus: status,
  desc: reason.nullable(),
  occurredAt: instant,
  /** 一次暂停多个任务时，这几条记录的 batchId 相同 */
  batchId: id.nullable(),
  rev,
});

/** 硬连接：先做 from，再做 to。只能在同一条任务流里。以前的备份里没有说明。 */
export const hardLinkSchema = z.object({ fromTaskId: id, toTaskId: id, description: reason.nullable().default(null), createdAt: instant });

/** 软关联：只表示有关。存的时候有两端，但不分谁在前。 */
export const softLinkSchema = z.object({
  id,
  fromType: scope,
  fromId: id,
  toType: scope,
  toId: id,
  description: reason.nullable(),
  createdAt: instant,
  updatedAt: instant,
  rev,
});

export const noteSchema = z.object({
  id,
  targetType: scope,
  targetId: id,
  content: filledText,
  createdAt: instant,
  /** 改过才有，界面显示“已修改” */
  updatedAt: instant.nullable(),
  rev,
});

export const tagSchema = z.object({
  id,
  name: filledText,
  color: z.enum(TAG_COLORS),
  createdAt: instant,
  updatedAt: instant,
  rev,
});

export const cardTagSchema = z.object({ cardId: id, tagId: id, createdAt: instant });

/** 保存下来的常用筛选。 */
export const savedFilterSchema = z.object({
  id,
  name: filledText,
  filter: filterSchema,
  createdAt: instant,
  updatedAt: instant,
  rev,
});

/** 整个工作区的数据，每一项对应数据库里的一张表。 */
export const workspaceSchema = z.object({
  cards: z.array(cardSchema),
  streams: z.array(streamSchema),
  tasks: z.array(taskSchema),
  statusEvents: z.array(statusEventSchema),
  hardLinks: z.array(hardLinkSchema),
  softLinks: z.array(softLinkSchema),
  notes: z.array(noteSchema),
  tags: z.array(tagSchema),
  cardTags: z.array(cardTagSchema),
  savedFilters: z.array(savedFilterSchema),
});

export type Scope = z.infer<typeof scope>;
export type Card = z.infer<typeof cardSchema>;
export type Stream = z.infer<typeof streamSchema>;
export type Task = z.infer<typeof taskSchema>;
export type StatusEvent = z.infer<typeof statusEventSchema>;
export type HardLink = z.infer<typeof hardLinkSchema>;
export type SoftLink = z.infer<typeof softLinkSchema>;
export type Note = z.infer<typeof noteSchema>;
export type Tag = z.infer<typeof tagSchema>;
export type CardTag = z.infer<typeof cardTagSchema>;
export type SavedFilter = z.infer<typeof savedFilterSchema>;
export type Workspace = z.infer<typeof workspaceSchema>;
