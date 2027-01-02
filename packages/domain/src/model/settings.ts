import { z } from "./zod.ts";

/** 快到期往后看多少天，可以直接选的几种。也可以自己填。 */
export const DUE_DAYS = [3, 7, 14, 30, 60] as const;
/** 只用来防止多按了几下 */
export const DUE_DAYS_MAX = 999;
export const MOTIONS = ["system", "reduce"] as const;
export type Motion = (typeof MOTIONS)[number];

export const settingsSchema = z.object({
  dueDays: z.number().int().min(1).max(DUE_DAYS_MAX),
  /** 动画：跟随电脑的设置，或始终减少 */
  motion: z.enum(MOTIONS),
  /** 弹窗后面的页面要不要模糊 */
  blur: z.boolean(),
});
export type Settings = z.infer<typeof settingsSchema>;

export const DEFAULT_SETTINGS: Settings = { dueDays: 14, motion: "system", blur: false };

/** 读以前存下的设置。后来才加的几项那时还没有，用默认值补上。 */
export const savedSettingsSchema = z.preprocess((saved) => ({ ...DEFAULT_SETTINGS, ...(saved as object) }), settingsSchema);

/** 自己填的天数。不是 1 到 999 的整数时返回 null。中文输入法打出来的全角数字也认。 */
export function readDueDays(text: string): number | null {
  const clean = text.normalize("NFKC").trim();
  const { success, data } = settingsSchema.shape.dueDays.safeParse(/^\d+$/.test(clean) ? Number(clean) : null);
  return success ? data : null;
}
