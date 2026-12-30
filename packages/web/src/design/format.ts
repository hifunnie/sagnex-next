import { daysBetween, localDay, type Ymd } from "@sagnex/domain";

/** 12-30 */
export const shortDay = (day: Ymd): string => day.slice(5);

/** 截止日期旁边的文字。做完的任务不提醒，只写日期。 */
export function formatDue(due: Ymd, today: Ymd, done = false): string {
  const days = daysBetween(today, due);
  if (!done && days < 0) return `逾期 ${-days} 天`;
  if (!done && days <= 2) return `${["今天", "明天", "后天"][days]}截止`;
  return `${shortDay(due)} 截止`;
}

/** 12-30，不是今年的带上年份。 */
export const formatDay = (day: Ymd, today: Ymd): string => (day.slice(0, 4) === today.slice(0, 4) ? shortDay(day) : day);

/** 一个时刻：12-30 14:05。不是今年的带上年份。 */
export function formatMoment(at: string, today: Ymd): string {
  const time = new Date(at);
  const day = localDay(time);
  const clock = [time.getHours(), time.getMinutes()].map((part) => String(part).padStart(2, "0")).join(":");
  return `${formatDay(day, today)} ${clock}`;
}

const UNITS = ["B", "KB", "MB", "GB"] as const;
const STEP = 1000;

/** 文件大小：860 B、31 KB、1.2 MB。 */
export function formatSize(bytes: number): string {
  const level = Math.min(UNITS.length - 1, bytes < 1 ? 0 : Math.floor(Math.log(bytes) / Math.log(STEP) + 1e-9));
  const size = bytes / STEP ** level;
  return `${level >= 2 && size < 10 ? size.toFixed(1) : Math.round(size)} ${UNITS[level]}`;
}
