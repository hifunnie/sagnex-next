/** 只有年月日的日期，例如 "2027-01-06"。 */
export type Ymd = string;

export type DueState = "overdue" | "soon" | "later";

const DAY_MS = 86_400_000;
/** 今天、明天、后天算临近。 */
const SOON_DAYS = 3;

/** 从 from 到 to 相差几天，to 更早时是负数。 */
export function daysBetween(from: Ymd, to: Ymd): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);
}

/** 往后（负数往前）数几天。 */
export function addDays(day: Ymd, days: number): Ymd {
  return new Date(Date.parse(day) + days * DAY_MS).toISOString().slice(0, 10);
}

export function dueState(due: Ymd, today: Ymd): DueState {
  const days = daysBetween(today, due);
  if (days < 0) return "overdue";
  return days < SOON_DAYS ? "soon" : "later";
}

/** 某个时刻在这台电脑上是哪一天。 */
export function localDay(at: Date): Ymd {
  return [at.getFullYear(), at.getMonth() + 1, at.getDate()].map((part) => String(part).padStart(2, "0")).join("-");
}
