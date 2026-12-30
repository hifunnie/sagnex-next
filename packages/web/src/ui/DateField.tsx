import type { Ymd } from "@sagnex/domain";
import { useState } from "react";
import { Button, IconButton } from "./Button";
import { monthDays, quickDays, shiftMonth } from "./calendar";
import { moveDay } from "./keys";
import styles from "./DateField.module.css";
import { PickButton } from "./Picker";
import { Popover } from "./Popover";

export interface DateFieldProps {
  label: string;
  value: Ymd | null;
  today: Ymd;
  onChange: (day: Ymd | null) => void;
  disabled?: boolean;
}

const WEEKDAYS = ["一", "二", "三", "四", "五", "六", "日"];
const monthOf = (day: Ymd) => day.slice(0, 7);

/** 件-7：选日期，和列表用同一种外框。 */
export function DateField({ label, value, today, onChange, disabled = false }: DateFieldProps) {
  const [month, setMonth] = useState(value ?? today);
  const [year = "", number = ""] = month.split("-");
  const head = (
    <>
      <IconButton icon="left" label="上个月" onClick={() => setMonth(shiftMonth(month, -1))} />
      <span className={styles.month} aria-live="polite">{`${year} 年 ${Number(number)} 月`}</span>
      <IconButton icon="right" label="下个月" onClick={() => setMonth(shiftMonth(month, 1))} />
    </>
  );
  return (
    <Popover
      title={label}
      head={head}
      trigger={({ onClick, ...props }) => (
        <PickButton
          {...props}
          label={label}
          icon="calendar"
          disabled={disabled}
          onClick={() => {
            setMonth(value ?? today);
            onClick();
          }}
        >
          {value ?? "没有"}
        </PickButton>
      )}
    >
      {(close) => {
        const pick = (day: Ymd | null) => {
          close();
          onChange(day);
        };
        return (
          <>
            <div className={styles.grid} onKeyDown={moveDay}>
              {WEEKDAYS.map((name) => (
                <span key={name} className={styles.weekday}>
                  {name}
                </span>
              ))}
              {monthDays(month).map((day) => (
                <button
                  key={day}
                  type="button"
                  className={styles.day}
                  aria-label={day}
                  aria-current={day === today ? "date" : undefined}
                  aria-pressed={day === value}
                  data-start={day === (value ?? today) || undefined}
                  data-outside={monthOf(day) !== monthOf(month) || undefined}
                  onClick={() => pick(day)}
                >
                  {Number(day.slice(8))}
                </button>
              ))}
            </div>
            <div className={styles.foot}>
              {quickDays(today).map(({ text, day }) => (
                <Button key={text} small onClick={() => pick(day)}>
                  {text}
                </Button>
              ))}
              {value && (
                <Button small kind="danger" onClick={() => pick(null)}>
                  清除
                </Button>
              )}
            </div>
          </>
        );
      }}
    </Popover>
  );
}
