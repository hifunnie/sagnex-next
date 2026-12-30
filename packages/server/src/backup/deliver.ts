import { randomBytes } from "node:crypto";
import { localDay, type StoredBackup } from "@sagnex/domain";
import { stampOf, timeOf } from "../storage/stamp.ts";
import { PART, type Place, ServiceProblem, type StoredFile } from "./services/service.ts";

const STEP_MS = 30_000;
const KEPT_DAYS = 30;

/** 备份-13：每个动作最多等 30 秒。对方不理会取消时，也不再等它。 */
export async function step<T>(stop: AbortSignal, work: (signal: AbortSignal) => Promise<T>, ms = STEP_MS): Promise<T> {
  const late = AbortSignal.timeout(ms);
  const signal = AbortSignal.any([stop, late]);
  signal.throwIfAborted();
  const aborted = Promise.withResolvers<never>();
  const onAbort = () => aborted.reject(late.aborted ? new ServiceProblem("unreachable", `等了 ${ms / 1000} 秒没有回应`) : signal.reason);
  signal.addEventListener("abort", onAbort);
  try {
    return await Promise.race([work(signal), aborted.promise]);
  } finally {
    signal.removeEventListener("abort", onAbort);
  }
}

const NAME = /^sagnex-([0-9a-f]{6})-(\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d\.\d{3}Z)\.(enc|json)$/;

export const backupName = (device: string, now: Date, encrypted: boolean) => `sagnex-${device}-${stampOf(now)}.${encrypted ? "enc" : "json"}`;

/** 从文件名看出是什么时候、哪台电脑存的。不是 Sagnex 存的返回 null。 */
export function backupOf(name: string, device: string): StoredBackup | null {
  const [, by, stamp, ending] = NAME.exec(name) ?? [];
  const savedAt = stamp === undefined ? null : timeOf(stamp);
  if (!savedAt || Number.isNaN(savedAt.getTime())) return null;
  return { name, savedAt: savedAt.toISOString(), own: by === device, encrypted: ending === "enc" };
}

/** 一个位置里的全部备份，新的在前。 */
export const backupsIn = async (place: Place, device: string, stop: AbortSignal) => backupsAmong(await step(stop, (signal) => place.list(signal)), device);

function backupsAmong(files: readonly StoredFile[], device: string): StoredBackup[] {
  return files.flatMap(({ name }) => backupOf(name, device) ?? []).toSorted((a, b) => (a.savedAt < b.savedAt ? 1 : -1));
}

/** 备份-14：存完再取回来比对，一致才算成功。 */
async function putChecked(place: Place, name: string, content: Buffer, stop: AbortSignal): Promise<void> {
  await step(stop, (signal) => place.put(name, content, signal));
  const back = await step(stop, (signal) => place.get(name, signal));
  if (back.equals(content)) return;
  await step(stop, (signal) => place.remove(name, signal));
  throw new ServiceProblem("other", "存进去的和取回来的不一样，没有算成功");
}

/** 备份-17、备份-18：留最近 30 天，每天只留最后一份。只清理这台电脑存的。 */
async function tidy(place: Place, device: string, stop: AbortSignal): Promise<void> {
  const days = new Set<string>();
  const files = await step(stop, (signal) => place.list(signal));
  // 上次中途断掉留下的半截文件。这台电脑同一时间只存一份，所以现在的都是没用的。
  const broken = files.filter(({ name }) => name.endsWith(PART) && backupOf(name.slice(0, -PART.length), device)?.own);
  for (const { name } of broken) await step(stop, (signal) => place.remove(name, signal));
  for (const { name, savedAt, own } of backupsAmong(files, device)) {
    if (!own) continue;
    const day = localDay(new Date(savedAt));
    const keep = !days.has(day) && days.size < KEPT_DAYS;
    days.add(day);
    if (!keep) await step(stop, (signal) => place.remove(name, signal));
  }
}

/** 送一份过去，成功以后再清理旧的。清理没成功不影响这一份，下次再清理。 */
export async function deliver(place: Place, content: string, { name, device }: { name: string; device: string }, stop: AbortSignal): Promise<void> {
  await putChecked(place, name, Buffer.from(content), stop);
  await tidy(place, device, stop).catch(() => undefined);
}

/** 用一个小文件把四个动作走一遍，全部对才算通过。没通过时写明是哪一步。 */
export async function tryOut(place: Place, stop: AbortSignal): Promise<void> {
  const name = `sagnex-test-${randomBytes(4).toString("hex")}.tmp`;
  const content = randomBytes(64);
  const at = async <T>(label: string, work: (signal: AbortSignal) => Promise<T>) => {
    try {
      return await step(stop, work);
    } catch (error) {
      if (error instanceof ServiceProblem) throw new ServiceProblem(error.reason, `${label}时没有成功：${error.message}`);
      throw error;
    }
  };
  await at("存文件", (signal) => place.put(name, content, signal));
  const files = await at("列文件", (signal) => place.list(signal));
  if (!files.some((file) => file.name === name)) throw new ServiceProblem("other", "存进去了，却列不出来");
  const back = await at("取文件", (signal) => place.get(name, signal));
  await at("删文件", (signal) => place.remove(name, signal));
  if (!back.equals(content)) throw new ServiceProblem("other", "存进去的和取回来的不一样");
}
