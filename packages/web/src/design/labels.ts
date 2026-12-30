import type { Priority, TagColor, TaskStatus } from "@sagnex/domain";

/** 卡片和任务流比任务多一种：还没有任务。 */
export type WorkStatus = TaskStatus | "empty";

export const STATUS_TEXT: Record<WorkStatus, string> = {
  todo: "待开始",
  in_progress: "进行中",
  paused: "已暂停",
  done: "已完成",
  empty: "还没有任务",
};

export const PRIORITY_TEXT: Record<Priority, string> = { high: "高优", normal: "普通", low: "低优" };

/** 选优先级时的几项，全站次序一样。 */
export const PRIORITY_OPTIONS = (["high", "normal", "low"] as const).map((value) => ({ value, text: PRIORITY_TEXT[value] }));

export const TAG_COLOR_TEXT: Record<TagColor, string> = {
  emerald: "翡翠绿",
  cerulean: "青岚蓝",
  indigo: "雾靛紫",
  amber: "暖琥珀",
  terracotta: "陶土红",
  pine: "松针青",
  ochre: "赤陶褐",
  slate: "石板灰",
};
