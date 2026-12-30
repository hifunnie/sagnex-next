import { addDays, type BackupEvery, localDay } from "@sagnex/domain";
import type { SavedService } from "./service-store.ts";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const FIRST_RETRY_MS = 10 * MINUTE;
const NEXT_RETRY_MS = HOUR;
const HOURS: Partial<Record<BackupEvery, number>> = { hour: 1, "six-hours": 6 };
const DAYS: Partial<Record<BackupEvery, number>> = { day: 1, week: 7 };

export interface Retry {
  tries: number;
  at: number;
}

/** 第一次没成功，10 分钟后再试，之后每小时一次。 */
export function nextRetry(before: Retry | undefined, now: Date): Retry {
  const tries = (before?.tries ?? 0) + 1;
  return { tries, at: now.getTime() + (tries === 1 ? FIRST_RETRY_MS : NEXT_RETRY_MS) };
}

/** 备份-12：上次成功以后，下一次是什么时候。按天的从那天零点算起。只手动时为 null。 */
export function nextAfter(every: BackupEvery, last: Date): Date | null {
  const hours = HOURS[every];
  if (hours !== undefined) return new Date(last.getTime() + hours * HOUR);
  const days = DAYS[every];
  return days === undefined ? null : new Date(`${addDays(localDay(last), days)}T00:00:00`);
}

/** 备份-12、备份-15：现在该不该自动送。没成功过的到了第二天马上送新的。 */
export function isDue({ enabled, rules, lastSuccess, problem }: SavedService, retry: Retry | undefined, now: Date): boolean {
  // 填得不对的，等用户改好，免得账号被锁。
  if (!enabled || rules.every === "manual" || problem?.reason === "wrong") return false;
  if (problem) {
    if (localDay(new Date(problem.at)) !== localDay(now)) return true;
    // 放不下的，第二天再试。
    return problem.reason !== "full" && (retry?.at ?? 0) <= now.getTime();
  }
  if (lastSuccess === null) return true;
  const last = new Date(lastSuccess);
  // 电脑的时间往回调过时，上次就成了以后，不能一直等下去。
  return last > now || nextAfter(rules.every, last)! <= now;
}
