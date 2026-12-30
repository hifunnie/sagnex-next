import type { ReactNode } from "react";
import { Icon } from "./Icon";
import { Key } from "./Marks";
import styles from "./TopBar.module.css";

export function TopBar({ children }: { children: ReactNode }) {
  return <header className={styles.bar}>{children}</header>;
}

export const BarSpace = () => <span className={styles.space} />;

export function Brand() {
  return (
    <span className={styles.brand}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path className={styles.leaf} d="M4 4h9a7 7 0 0 1 7 7v9h-9a7 7 0 0 1-7-7z" />
        <path className={styles.vein} d="M8 8c5 1 7 4 8 8" />
      </svg>
      <span className={styles.name}>Sagnex</span>
    </span>
  );
}

export interface NavProps<T extends string> {
  /** 现在在哪个页面。都不是时为 null */
  value: T | null;
  options: readonly { value: T; text: string }[];
  onChange: (value: T) => void;
}

/** 几个主页面，位置不变。 */
export function Nav<T extends string>({ value, options, onChange }: NavProps<T>) {
  return (
    <nav aria-label="主页面" className={styles.nav}>
      {options.map((option) => (
        <button key={option.value} type="button" aria-current={option.value === value ? "page" : undefined} onClick={() => onChange(option.value)}>
          {option.text}
        </button>
      ))}
    </nav>
  );
}

export function SearchButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className={styles.search} aria-label="搜索" onClick={onClick}>
      <Icon name="search" />
      <span>搜索</span>
      <Key>Ctrl K</Key>
    </button>
  );
}
