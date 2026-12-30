import { addDays, type Ymd } from "@sagnex/domain";

const WEEKS_SHOWN = 6;

/** 星期几，周一是 0。 */
const weekday = (day: Ymd) => (new Date(Date.parse(day)).getUTCDay() + 6) % 7;

/** 往后（负数往前）数几个月的 1 日。 */
export function shiftMonth(day: Ymd, months: number): Ymd {
  const [year = 0, month = 0] = day.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1 + months, 1)).toISOString().slice(0, 10);
}

/** 日历上显示的六周，从周一开始，前后补上相邻月份的日期。 */
export function monthDays(day: Ymd): Ymd[] {
  const first = shiftMonth(day, 0);
  const start = addDays(first, -weekday(first));
  return Array.from({ length: WEEKS_SHOWN * 7 }, (_, index) => addDays(start, index));
}

/** 件-7：常用的几个日期。 */
export function quickDays(today: Ymd): { text: string; day: Ymd }[] {
  return [
    { text: "今天", day: today },
    { text: "明天", day: addDays(today, 1) },
    { text: "一周后", day: addDays(today, 7) },
  ];
}
