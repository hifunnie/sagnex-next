import type { StoredBackup } from "@sagnex/domain";
import { stampOf, timeOf } from "../storage/stamp.ts";

/** 从文件名看得出来的：什么时候、谁存的、有没有加密。 */
export type Named = Pick<StoredBackup, "savedAt" | "own" | "encrypted" | "reason">;

/** 一处备份的文件怎么取名，怎么从名称认出来。不是 Sagnex 存的返回 null。 */
export interface Naming {
  nameFor: (now: Date, encrypted: boolean) => string;
  read: (name: string) => Named | null;
}

const STAMP = String.raw`(\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d\.\d{3}Z)`;
const SENT = new RegExp(`^sagnex-([0-9a-f]{6})-${STAMP}\\.(enc|json)$`);
const LOCAL = new RegExp(`^${STAMP}-(daily|before-[\\w.-]+)\\.json$`);
/** 恢复前自动存的，见 import-workspace.ts */
const BEFORE_RESTORE = "before-import";

function savedAt(stamp: string | undefined): string | null {
  const time = timeOf(stamp ?? "");
  return Number.isNaN(time.getTime()) ? null : time.toISOString();
}

/** 存到别处的：名称里带着这台电脑的随机编号，几台电脑可以存在一起。 */
export const sentNaming = (device: string): Naming => ({
  nameFor: (now, encrypted) => `sagnex-${device}-${stampOf(now)}.${encrypted ? "enc" : "json"}`,
  read: (name) => {
    const [, by, stamp, ending] = SENT.exec(name) ?? [];
    const at = savedAt(stamp);
    return at === null ? null : { savedAt: at, own: by === device, encrypted: ending === "enc", reason: null };
  },
});

/** 存在本机的：沿用一直以来的名称，退回旧版也认得（备份-44）。 */
export const LOCAL_NAMING: Naming = {
  nameFor: (now) => `${stampOf(now)}-daily.json`,
  read: (name) => {
    const [, stamp, what] = LOCAL.exec(name) ?? [];
    const at = savedAt(stamp);
    const reason = what === "daily" ? null : what === BEFORE_RESTORE ? "restore" : "update";
    return at === null ? null : { savedAt: at, own: true, encrypted: false, reason };
  },
};
