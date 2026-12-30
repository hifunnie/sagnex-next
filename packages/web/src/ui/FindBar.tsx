import type { ReactNode } from "react";
import styles from "./FindBar.module.css";
import { Icon } from "./Icon";

/** 查找用的一行：几个选择框、搜索框、切换按钮（全部-1）。窄屏时搜索框单独一行。 */
export const FindBar = ({ label, children }: { label: string; children: ReactNode }) => (
  <div role="search" aria-label={label} className={styles.bar}>
    {children}
  </div>
);

/** 找到多少，写在结果上面 */
export const FindCount = ({ children }: { children: ReactNode }) => <p className={styles.count}>{children}</p>;

export interface FindChip {
  id: string;
  text: string;
  onRemove: () => void;
}

export interface FindBoxProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** 选好的条件，可以单个去掉（全部-4） */
  chips: readonly FindChip[];
  /** 右边的按钮 */
  children: ReactNode;
}

export function FindBox({ label, value, onChange, chips, children }: FindBoxProps) {
  return (
    <div className={styles.box}>
      <Icon name="search" />
      {chips.map(({ id, text, onRemove }) => (
        <span key={id} className={styles.chip}>
          {text}
          <button type="button" aria-label={`去掉“${text}”`} onClick={onRemove}>
            <Icon name="close" small />
          </button>
        </span>
      ))}
      <input value={value} onChange={(event) => onChange(event.target.value)} placeholder={label} aria-label={label} />
      {children}
    </div>
  );
}
