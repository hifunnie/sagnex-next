import type { BackupEvery, BackupRules, BackupStock, ServiceView, Ymd } from "@sagnex/domain";
import { localDay } from "@sagnex/domain";
import { formatDay, formatMoment, formatSize } from "@/design";
import { reasonOf } from "@/features/shared/PasswordDialog";
import { showProblem, showToast } from "@/ui";

export const EVERY_TEXT: Readonly<Record<BackupEvery, string>> = { hour: "每小时", "six-hours": "每 6 小时", day: "每天", week: "每周", manual: "只手动" };
export const keepDaysText = (days: BackupRules["keepDays"]) => (days === null ? "一直留着" : days === 365 ? "1 年" : `${days} 天`);
export const keepAtLeastText = (count: BackupRules["keepAtLeast"]) => `${count} 份`;
export const maxMbText = (mb: BackupRules["maxMb"]) => (mb === null ? "不限" : mb === 1000 ? "1 GB" : `${mb} MB`);
export const remindDaysText = (days: BackupRules["remindDays"]) => (days === null ? "不提醒" : `${days} 天`);

export const stockText = ({ count, bytes }: BackupStock) => (bytes === null || count === 0 ? `${count} 份` : `${count} 份，共 ${formatSize(bytes)}`);

export const hasProblem = ({ enabled, busy, problem }: ServiceView) => enabled && !busy && problem !== null;

/** 上次的结果，没成功时是原因。 */
export function statusOf({ busy, enabled, problem, retryAt, lastSuccess, skipped }: ServiceView, today: Ymd): string {
  if (busy) return "正在备份…";
  if (!enabled) return "已停用";
  if (problem) return `${problem.text}${retryAt ? `，${formatMoment(retryAt, today)} 再试` : ""}`;
  if (lastSuccess === null) return "还没有备份过";
  return `${formatMoment(lastSuccess, today)} ${skipped ? "看过，内容没变" : "已备份"}`;
}

/** 下次什么时候。按天和按周的，打开 Sagnex 时就会备份，所以只写日期。 */
export function nextOf({ busy, rules: { every }, nextAt }: ServiceView, today: Ymd): string {
  if (busy || nextAt === null) return "";
  const byDay = every === "day" || every === "week";
  return `下次 ${byDay ? formatDay(localDay(new Date(nextAt)), today) : formatMoment(nextAt, today)}`;
}

/** 用间隔号连起来，空的不写。 */
export const joined = (...parts: readonly string[]) => parts.filter((part) => part !== "").join(" · ");

/** 成功时说明做了什么，没成功时说明原因。 */
export const report = (work: Promise<void>, done: string) =>
  work.then(
    () => showToast(done),
    (error: unknown) => showProblem(reasonOf(error)),
  );
/** 弹窗里做一件事，返回是否成功。成功后关掉弹窗。 */
export async function submitted(work: () => Promise<void>, { done, onClose }: { done: string; onClose: () => void }): Promise<boolean> {
  try {
    await work();
    onClose();
    showToast(done);
    return true;
  } catch (error) {
    showProblem(reasonOf(error));
    return false;
  }
}
