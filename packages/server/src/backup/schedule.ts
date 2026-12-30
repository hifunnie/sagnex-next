import { localDay } from "@sagnex/domain";
import type { SavedService } from "./service-store.ts";

const MINUTE = 60_000;
const FIRST_RETRY_MS = 10 * MINUTE;
const NEXT_RETRY_MS = 60 * MINUTE;

export interface Retry {
  tries: number;
  at: number;
}

/** 第一次没成功，10 分钟后再试，之后每小时一次。 */
export function nextRetry(before: Retry | undefined, now: Date): Retry {
  const tries = (before?.tries ?? 0) + 1;
  return { tries, at: now.getTime() + (tries === 1 ? FIRST_RETRY_MS : NEXT_RETRY_MS) };
}

/** 备份-12、备份-15：现在该不该送。到了第二天马上送新的。 */
export function isDue({ enabled, lastSuccess, problem }: SavedService, retry: Retry | undefined, now: Date): boolean {
  const isToday = (at: string | undefined | null) => Boolean(at) && localDay(new Date(at!)) === localDay(now);
  if (!enabled || isToday(lastSuccess)) return false;
  // 填得不对的，等用户改好，免得账号被锁。
  if (problem?.reason === "wrong") return false;
  if (!isToday(problem?.at)) return true;
  // 放不下的，第二天再试。
  return problem?.reason !== "full" && (retry?.at ?? 0) <= now.getTime();
}
