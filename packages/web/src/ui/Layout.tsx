import type { ReactNode } from "react";
import type { WorkStatus } from "@/design";
import styles from "./Layout.module.css";
import { Count, StatusMark } from "./Marks";

/** 页面的内容区，所有页面左右留白一样。reading 用在详情，不排得太宽；beside 表示右边开着抽屉，要让出位置（抽屉-1）。 */
export function Page({ reading, beside, children }: { reading?: boolean; beside?: boolean; children: ReactNode }) {
  return (
    <main className={styles.page} data-reading={reading} data-beside={beside}>
      {children}
    </main>
  );
}

/** 一区的标题：状态符号、名称、数量，右边可以放按钮。 */
export function SectionHead({ title, status, count, children }: { title: string; status?: WorkStatus; count?: number; children?: ReactNode }) {
  return (
    <header className={styles.section}>
      {status && <StatusMark status={status} plain />}
      <h2>{title}</h2>
      {count !== undefined && <Count>{count}</Count>}
      <span className={styles.space} />
      {children}
    </header>
  );
}

/** 卡片网格：每张至少 390 宽，放得下就多排几列。 */
export const CardGrid = ({ children }: { children: ReactNode }) => <div className={styles.grid}>{children}</div>;

/** 没有内容时的说明，下面可以放一两个按钮。 */
export function Blank({ title, about, children }: { title: string; about: string; children?: ReactNode }) {
  return (
    <div className={styles.blank}>
      <h2>{title}</h2>
      <p>{about}</p>
      {children && <div className={styles.actions}>{children}</div>}
    </div>
  );
}
