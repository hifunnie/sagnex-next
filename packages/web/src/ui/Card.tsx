import type { ReactNode } from "react";
import type { WorkStatus } from "@/design";
import styles from "./Card.module.css";

export interface CardProps {
  status: WorkStatus;
  archived?: boolean;
  /** 整张都能点，鼠标经过时浮起 */
  lift?: boolean;
  children: ReactNode;
}

/** 卡片的底子：聚焦、全部、关系图共用。底色只跟状态走（样-2）。 */
export function Card({ status, archived = false, lift = false, children }: CardProps) {
  return (
    <article className={styles.card} data-status={status} data-archived={archived || undefined} data-lift={lift || undefined}>
      {children}
    </article>
  );
}

/** 第一行：名称，右边放进度或状态。cover 时点卡片的空白处也算点名称。 */
export function CardHead({ title, onOpen, cover = false, children }: { title: string; onOpen: () => void; cover?: boolean; children?: ReactNode }) {
  return (
    <header className={styles.head}>
      <h3 className={styles.title}>
        <button type="button" data-cover={cover || undefined} onClick={onOpen}>
          {title}
        </button>
      </h3>
      {children}
    </header>
  );
}

export function Progress({ done, total }: { done: number; total: number }) {
  return (
    <span className={styles.progress} data-tip={`已完成 ${done} 个，共 ${total} 个`}>
      {done}/{total}
    </span>
  );
}

export function ProgressBar({ done, total }: { done: number; total: number }) {
  return (
    <svg className={styles.bar} viewBox="0 0 100 1" preserveAspectRatio="none" aria-hidden="true">
      <rect className={styles.barFill} width={total === 0 ? 0 : (done / total) * 100} height="1" />
    </svg>
  );
}
