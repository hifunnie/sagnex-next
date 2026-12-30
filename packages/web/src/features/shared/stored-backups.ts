import type { StoredBackup } from "@sagnex/domain";
import { useEffect, useState } from "react";
import { listBackups } from "@/data/services";
import { formatSize } from "@/design";
import { reasonOf } from "./PasswordDialog";

export type Found = { backups: readonly StoredBackup[] } | { problem: string };

/** 读一个来源里的备份，还没读到时为 null。换了来源以后，之前的结果不再用。version 变了就重新读，读到之前先显示原来的。 */
export function useBackups(from: string, version = ""): Found | null {
  const [found, setFound] = useState<{ from: string; result: Found } | null>(null);
  useEffect(() => {
    let left = false;
    const show = (result: Found) => {
      if (!left) setFound({ from, result });
    };
    listBackups(from).then(
      (backups) => show({ backups }),
      (error: unknown) => show({ problem: reasonOf(error) }),
    );
    return () => {
      left = true;
    };
  }, [from, version]);
  return found?.from === from ? found.result : null;
}

/** 一份备份的说明：多大、有没有加密、谁存的。 */
export const describeBackup = ({ own, encrypted, bytes }: StoredBackup) =>
  [...(bytes === null ? [] : [formatSize(bytes)]), ...(encrypted ? ["已加密"] : []), own ? "这台电脑存的" : "另一台电脑存的"].join(" · ");
