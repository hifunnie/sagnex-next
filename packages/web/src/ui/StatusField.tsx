import type { TaskStatus } from "@sagnex/domain";
import { useRef, useState } from "react";
import { Button } from "./Button";
import { Segments, type SegmentsProps, TextField } from "./Fields";
import styles from "./StatusField.module.css";
import { useUnsaved } from "./unsaved";
import { useEscape } from "./use-escape";

export interface StatusFieldProps {
  value: TaskStatus;
  options: SegmentsProps<TaskStatus>["options"];
  /** 选了新状态后问什么，例如“为什么改成‘已暂停’” */
  question: (to: TaskStatus) => string;
  maxLength: number;
  disabled?: boolean;
  /** 返回是否成功。没成功时写的内容还在 */
  onConfirm: (to: TaskStatus, reason: string) => Promise<boolean>;
}

/** 抽屉-5：选新状态，写一句为什么，点确定才一起保存。 */
export function StatusField({ value, options, question, maxLength, disabled = false, onConfirm }: StatusFieldProps) {
  const root = useRef<HTMLDivElement>(null);
  const [to, setTo] = useState<TaskStatus | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  // 别处已经改成了这个状态时，不用再问。
  const asking = to !== null && to !== value && !disabled;
  const cancel = () => {
    setTo(null);
    setReason("");
  };
  useEscape(asking, cancel);
  useUnsaved(asking && reason.trim() !== "", root);
  const confirm = async () => {
    if (!asking || busy) return;
    setBusy(true);
    if (await onConfirm(to, reason)) cancel();
    setBusy(false);
  };
  return (
    <div ref={root}>
      <Segments label="状态" wide value={asking ? to : value} options={options} onChange={setTo} disabled={disabled} />
      {asking && (
        <div className={styles.why} data-status={to}>
          <TextField key={to} focused label={question(to)} value={reason} onChange={setReason} onEnter={() => void confirm()} maxLength={maxLength} placeholder="可以不写" />
          <div className={styles.actions}>
            <small>回车确定</small>
            <Button small onClick={cancel}>
              取消
            </Button>
            <Button small kind="primary" disabled={busy} onClick={() => void confirm()}>
              确定
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
