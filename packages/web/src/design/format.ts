import { daysBetween, type Ymd } from "@sagnex/domain";

/** 12-30 */
export const shortDay = (day: Ymd): string => day.slice(5);

/** 截止日期旁边的文字。做完的任务不提醒，只写日期。 */
export function formatDue(due: Ymd, today: Ymd, done = false): string {
  const days = daysBetween(today, due);
  if (!done && days < 0) return `逾期 ${-days} 天`;
  if (!done && days <= 2) return `${["今天", "明天", "后天"][days]}截止`;
  return `${shortDay(due)} 截止`;
}
