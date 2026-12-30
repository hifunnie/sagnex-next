import { type CSSProperties, type ReactNode, useEffect, useRef } from "react";
import type { WorkStatus } from "@/design";
import styles from "./News.module.css";
import { Popover } from "./Popover";

export interface NewsLine {
  id: string;
  /** 哪一天，已经写成要显示的样子 */
  day: string;
  /** 例如“完成” */
  verb: string;
  /** 写备注时为 null */
  status: WorkStatus | null;
  title: string;
  /** 原因或备注内容 */
  text: string | null;
}

const Words = ({ day, verb, status, title, text }: NewsLine) => (
  <>
    <span className={styles.day}>{day}</span>
    <b className={styles.verb} data-status={status ?? undefined}>
      {verb}
    </b>
    <b className={styles.title}>{title}</b>
    {text && <span className={styles.text}>{text}</span>}
  </>
);

/** 看得见三行，再多留一行用来淡出 */
const KEPT = 4;

/** 过去-8：滚动字幕。lines 是已经发生的，新的在最后。点一下展开 children。 */
export function Caption({ lines, onOpen, children }: { lines: readonly NewsLine[]; onOpen: () => void; children: ReactNode }) {
  const shown = lines.slice(-KEPT);
  return (
    <Popover
      title="发生过的事"
      side="center"
      trigger={({ onClick, ...props }) => (
        <button
          {...props}
          type="button"
          className={styles.caption}
          data-tip="点开看全部"
          onClick={() => {
            onOpen();
            onClick();
          }}
        >
          {shown.map((line, index) => {
            const row = shown.length - 1 - index;
            return (
              <span key={line.id} className={styles.line} data-row={row} style={{ "--at-row": row } as CSSProperties}>
                <Words {...line} />
              </span>
            );
          })}
        </button>
      )}
    >
      {() => children}
    </Popover>
  );
}

export interface NewsListProps {
  lines: readonly NewsLine[];
  /** 说到第几条，后面的颜色更淡 */
  current: number;
  /** panel 是列表所在的浮层，画面要避开它 */
  onChoose: (index: number, panel: Element | null) => void;
}

/** 过去-11：从早到晚的全部记录，打开时停在说到的那一条。 */
export function NewsList({ lines, current, onChoose }: NewsListProps) {
  const root = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const list = root.current;
    const row = list?.querySelector<HTMLElement>('[aria-current="true"]');
    if (list && row) list.scrollTop = row.offsetTop - (list.clientHeight - row.offsetHeight) / 2;
  }, []);
  return (
    <ol ref={root} className={styles.list}>
      {lines.map((line, index) => (
        <li key={line.id}>
          <button
            type="button"
            aria-current={index === current}
            data-start={index === current || undefined}
            data-later={index > current || undefined}
            onClick={(event) => onChoose(index, event.currentTarget.closest('[role="dialog"]'))}
          >
            <Words {...line} />
          </button>
        </li>
      ))}
    </ol>
  );
}
