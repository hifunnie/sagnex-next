import { randomBytes } from "node:crypto";
import type { BackupStock, StoredBackup } from "@sagnex/domain";
import { stampOf, timeOf } from "../storage/stamp.ts";
import { PART, type Place, ServiceProblem, type StoredFile } from "./services/service.ts";

const STEP_MS = 30_000;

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

/** 哪台电脑在看，它把哪些标成了“一直保留”。 */
export interface Viewer {
  device: string;
  pinned: readonly string[];
}

/** 从文件名看出是什么时候、哪台电脑存的。不是 Sagnex 存的返回 null。 */
export function backupOf({ name, bytes }: StoredFile, { device, pinned }: Viewer): StoredBackup | null {
  const [, by, stamp, ending] = NAME.exec(name) ?? [];
  const savedAt = stamp === undefined ? null : timeOf(stamp);
  if (!savedAt || Number.isNaN(savedAt.getTime())) return null;
  return { name, savedAt: savedAt.toISOString(), own: by === device, encrypted: ending === "enc", bytes, pinned: pinned.includes(name) };
}

/** 一个位置里的全部备份，新的在前。 */
export const backupsIn = async (place: Place, viewer: Viewer, stop: AbortSignal) => backupsAmong(await step(stop, (signal) => place.list(signal)), viewer);

function backupsAmong(files: readonly StoredFile[], viewer: Viewer): StoredBackup[] {
  return files.flatMap((file) => backupOf(file, viewer) ?? []).toSorted((a, b) => (a.savedAt < b.savedAt ? 1 : -1));
}

/** 一共几份、多大。有一份不知道大小，就不说总共多大。 */
export const stockOf = (backups: readonly StoredBackup[]): BackupStock => ({
  count: backups.length,
  bytes: backups.reduce<number | null>((sum, { bytes }) => (sum === null || bytes === null ? null : sum + bytes), 0),
});

/** 备份-14：存完再取回来比对，一致才算成功。 */
export async function putChecked(place: Place, name: string, content: Buffer, stop: AbortSignal): Promise<void> {
  await step(stop, (signal) => place.put(name, content, signal));
  const back = await step(stop, (signal) => place.get(name, signal));
  if (back.equals(content)) return;
  await step(stop, (signal) => place.remove(name, signal));
  throw new ServiceProblem("other", "存进去的和取回来的不一样，没有算成功");
}

/** 备份-18：清理旧的，和这台电脑上次中途断掉留下的半截文件。outdated 说哪些是旧的。返回清理以后还有哪些。 */
export async function tidy(place: Place, viewer: Viewer, outdated: (backups: readonly StoredBackup[]) => readonly string[], stop: AbortSignal): Promise<StoredBackup[]> {
  const files = await step(stop, (signal) => place.list(signal));
  // 这台电脑同一时间只存一份，所以现在的半截文件都是没用的。
  const broken = files.filter(({ name }) => name.endsWith(PART) && backupOf({ name: name.slice(0, -PART.length), bytes: null }, viewer)?.own);
  const backups = backupsAmong(files, viewer);
  const old = new Set(outdated(backups));
  for (const name of [...broken.map((file) => file.name), ...old]) await step(stop, (signal) => place.remove(name, signal));
  return backups.filter(({ name }) => !old.has(name));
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
