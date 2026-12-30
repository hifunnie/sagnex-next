import { z } from "./zod.ts";

/** “即将截止”往后看多少天。 */
export const DUE_DAYS = [7, 14, 30] as const;
export const MOTIONS = ["system", "reduce"] as const;
export type Motion = (typeof MOTIONS)[number];
export type DueDays = (typeof DUE_DAYS)[number];

export const settingsSchema = z.object({
  dueDays: z.literal(DUE_DAYS),
  /** 动画：跟随电脑的设置，或始终减少 */
  motion: z.enum(MOTIONS),
  /** 弹窗后面的页面要不要模糊 */
  blur: z.boolean(),
});
export type Settings = z.infer<typeof settingsSchema>;

export const DEFAULT_SETTINGS: Settings = { dueDays: 14, motion: "system", blur: false };

/** 读以前存下的设置。后来才加的几项那时还没有，用默认值补上。 */
export const savedSettingsSchema = z.preprocess((saved) => ({ ...DEFAULT_SETTINGS, ...(saved as object) }), settingsSchema);
