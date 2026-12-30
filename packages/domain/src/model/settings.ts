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
});
export type Settings = z.infer<typeof settingsSchema>;

export const DEFAULT_SETTINGS: Settings = { dueDays: 14, motion: "system" };
