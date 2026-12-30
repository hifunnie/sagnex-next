import { z } from "zod";

/** 日志留多久，天（日志-7）。 */
export const LOG_DAYS = [7, 30, 90] as const;
export type LogDays = (typeof LOG_DAYS)[number];

/** 在哪里出的错：处理操作和读取、页面、备份、确认账号、启动，或整个程序停了。 */
export const LOG_PLACES = ["request", "page", "backup", "login", "start", "crash"] as const;
export type LogPlace = (typeof LOG_PLACES)[number];

/** 出错时在哪一页。 */
export const LOG_PAGES = ["focus", "all", "past", "card", "gallery"] as const;
export type LogPage = (typeof LOG_PAGES)[number];

/** 最多列出几种错（日志-11） */
export const MOST_LOG_PROBLEMS = 50;

/** 日志里出过的一种错。同一个错合成一条（日志-11）。 */
export interface LogProblem {
  id: string;
  place: LogPlace;
  page: LogPage | null;
  /** 错误的种类，程序里的说法 */
  name: string;
  text: string;
  /** 程序走到了哪一行，最近的在前 */
  trace: string[];
  /** 最近一次是哪一版 */
  version: string;
  times: number;
  first: string;
  last: string;
}

/** 设置里的“日志”页要显示的。 */
export interface LogView {
  keepDays: LogDays;
  /** “详细”到什么时候，平常时为 null（日志-9） */
  detailUntil: string | null;
  /** 现在占多少空间 */
  bytes: number;
  /** 最近出过的在前 */
  problems: LogProblem[];
}

export const logChangeSchema = z.object({ keepDays: z.literal(LOG_DAYS).optional(), detail: z.boolean().optional() });
export type LogChange = z.infer<typeof logChangeSchema>;

const page = z.enum(LOG_PAGES);
/** 页面报来的错。引用的文字由服务去掉（日志-4）。 */
export const pageFaultSchema = z.object({ page, name: z.string().max(100), message: z.string().max(2000), stack: z.string().max(8000) });
export type PageFault = z.infer<typeof pageFaultSchema>;

/** 页面卡住了多久，毫秒。 */
export const pageStuckSchema = z.object({ page, ms: z.int().min(0) });
export type PageStuck = z.infer<typeof pageStuckSchema>;
