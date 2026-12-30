import { PRIORITIES, TASK_STATUSES } from "./task.ts";
import { z } from "./zod.ts";

/** 卡片的状态，empty 表示还没有任务。 */
export const CARD_STATUSES = [...TASK_STATUSES, "empty"] as const;

/** 有逾期的、快到期的、没有截止日期的 */
export const DUE_FILTERS = ["overdue", "soon", "none"] as const;

/** 查找卡片的条件（全部-3）。同一类里满足一个就行，不同类要都满足。 */
export const filterSchema = z.object({
  keyword: z.string(),
  statuses: z.array(z.enum(CARD_STATUSES)),
  priorities: z.array(z.enum(PRIORITIES)),
  tagIds: z.array(z.string()),
  due: z.enum(DUE_FILTERS).nullable(),
  /** 看已归档的，还是没归档的 */
  archived: z.boolean(),
});
export type Filter = z.infer<typeof filterSchema>;

export const NO_FILTER: Filter = { keyword: "", statuses: [], priorities: [], tagIds: [], due: null, archived: false };
