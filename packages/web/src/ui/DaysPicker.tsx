import { DUE_DAYS, DUE_DAYS_MAX, type DueState, readDueDays } from "@sagnex/domain";
import { type ReactNode, useState } from "react";
import { Button } from "./Button";
import styles from "./DaysPicker.module.css";
import { Segments, TextField } from "./Fields";
import { Popover, PopoverBody } from "./Popover";

const DAYS = DUE_DAYS.map((days) => ({ value: String(days), text: `${days} 天` }));
const URGENT: Record<DueState | "none", string> = { overdue: "有逾期的。", soon: "三天内有要到期的。", later: "", none: "" };

/** 矩形框里写数字，三位数时框变宽（聚焦-17）。 */
function DaysMark({ days }: { days: number }) {
  const width = days > 99 ? 31 : 24;
  return (
    <svg className={styles.mark} width={width} height="24" viewBox={`0 0 ${width} 24`} aria-hidden="true">
      <rect x="2" y="3" width={width - 4} height="18" rx="4.5" />
      <text x={width / 2} y="12.4">
        {days}
      </text>
    </svg>
  );
}

function DaysForm({ days, onChange }: { days: number; onChange: (days: number) => void }) {
  const known = DAYS.some(({ value }) => value === String(days));
  const [text, setText] = useState(known ? "" : String(days));
  const [wrong, setWrong] = useState(false);
  const submit = () => {
    const next = readDueDays(text);
    if (next === null) setWrong(true);
    else onChange(next);
  };
  const write = (next: string) => {
    setText(next);
    setWrong(false);
  };
  return (
    <PopoverBody>
      <Segments wide focused label="常用的天数" value={String(days)} options={DAYS} onChange={(value) => onChange(Number(value))} />
      <div className={styles.own}>
        <span>自定义</span>
        <TextField hideLabel label="自定义天数" value={text} onChange={write} onEnter={submit} numeric />
        <span>天</span>
        <Button onClick={submit}>确定</Button>
      </div>
      {wrong && (
        <p role="alert" className={styles.wrong}>
          请填 1 到 {DUE_DAYS_MAX} 的整数
        </p>
      )}
    </PopoverBody>
  );
}

export interface DaysPickerProps {
  days: number;
  /** 最急的一项有多急，决定颜色（聚焦-18） */
  urgent: DueState | "none";
  onChange: (days: number) => void;
  /** 连在右边的另一块 */
  children: ReactNode;
}

/** 左边是天数，点开修改；右边连着按这个天数得到的结果。 */
export function DaysPicker({ days, urgent, onChange, children }: DaysPickerProps) {
  const label = `${URGENT[urgent]}看 ${days} 天内到期的，点一下修改`;
  return (
    <div className={styles.pair}>
      <Popover
        title="看几天内到期的"
        trigger={(props) => (
          <button {...props} type="button" className={styles.days} data-urgent={urgent} aria-label={label} data-tip={label}>
            <DaysMark days={days} />
          </button>
        )}
      >
        {(close) => (
          <DaysForm
            days={days}
            onChange={(next) => {
              close();
              if (next !== days) onChange(next);
            }}
          />
        )}
      </Popover>
      {children}
    </div>
  );
}
