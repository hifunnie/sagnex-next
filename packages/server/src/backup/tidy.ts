import { addDays, type BackupRules, localDay, type StoredBackup } from "@sagnex/domain";

const MB = 1_000_000;

/** 备份-17、备份-36：按规则该清理掉哪些，返回文件名。backups 从新到旧。只看这台电脑自动存的，“一直保留”的不删，恢复前、更新前存的不管。 */
export function outdated(backups: readonly StoredBackup[], { keepDays, keepAtLeast, maxMb }: BackupRules, now: Date): string[] {
  const own = backups.filter((backup) => backup.own && !backup.reason);
  const today = localDay(now);
  const oldest = keepDays === null ? null : addDays(today, -keepDays);
  const days = new Set<string>();
  const old = new Set<StoredBackup>();
  own.forEach((backup, at) => {
    const day = localDay(new Date(backup.savedAt));
    const isLast = !days.has(day);
    days.add(day);
    const wanted = day >= today || (isLast && (oldest === null || day > oldest));
    if (at >= keepAtLeast && !backup.pinned && !wanted) old.add(backup);
  });
  if (maxMb !== null) {
    let bytes = own.reduce((sum, backup) => sum + (old.has(backup) ? 0 : (backup.bytes ?? 0)), 0);
    for (const backup of own.slice(keepAtLeast).toReversed()) {
      if (bytes <= maxMb * MB) break;
      if (backup.pinned || old.has(backup)) continue;
      old.add(backup);
      bytes -= backup.bytes ?? 0;
    }
  }
  return own.filter((backup) => old.has(backup)).map(({ name }) => name);
}
