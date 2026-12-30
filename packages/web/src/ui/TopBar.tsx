import type { ReactNode } from "react";
import { BrandMark } from "./BrandMark";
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
      <BrandMark />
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
