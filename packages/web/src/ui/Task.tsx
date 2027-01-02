import { dueState, type Priority, type TaskStatus, type Ymd } from "@sagnex/domain";
import type { ReactNode } from "react";
import { formatDue, PRIORITY_TEXT, shortDay, STATUS_TEXT } from "@/design";
import { Icon } from "./Icon";
import { StatusMark } from "./Marks";
import type { TriggerProps } from "./Popover";
import styles from "./Task.module.css";

export interface TaskBrief {
  id: string;
  title: string;
  status: TaskStatus;
}

export interface FocalTaskInfo extends TaskBrief {
  priority: Priority;
  due: Ymd | null;
  description: string | null;
  /** 最近一次状态变化的原因，鼠标停在状态上时显示 */
  reason: string | null;
}

export interface FocalTaskProps {
  task: FocalTaskInfo;
  today: Ymd;
  onOpen: () => void;
  /** 右上角的备注按钮 */
  notes: ReactNode;
}

/** 任务的状态：只有符号和文字，底色由整块任务表示（样-9）。 */
function Status({ status, reason, onOpen }: { status: TaskStatus; reason: string | null; onOpen?: () => void }) {
  return (
    <span className={styles.status} data-tip={reason ?? undefined} onClick={onOpen}>
      <StatusMark status={status} plain />
      {STATUS_TEXT[status]}
    </span>
  );
}

/** 卡片中间聚焦的任务，唯一显示文字的一个（样-4）。 */
export function FocalTask({ task, today, onOpen, notes }: FocalTaskProps) {
  const { title, status, priority, due, description, reason } = task;
  return (
    <div className={styles.task} data-status={status} data-kind="focal">
      <div className={styles.line}>
        <button type="button" className={styles.title} onClick={onOpen}>
          {title}
        </button>
        {notes}
      </div>
      <p className={styles.description} data-tip={description ?? undefined}>
        {description}
      </p>
      <div className={styles.meta}>
        <Status status={status} reason={reason} />
        <span className={styles.space} />
        {due ? <span data-tone={dueState(due, today)}>{formatDue(due, today)}</span> : priority === "high" && <span data-tone="danger">{PRIORITY_TEXT.high}</span>}
      </div>
    </div>
  );
}

/** 备注按钮，有备注时带底色和数量。点开什么由使用的页面决定。 */
export function NoteButton({ count, ...rest }: { count: number } & Partial<TriggerProps>) {
  return (
    <button {...rest} type="button" className={styles.note} data-filled={count > 0 || undefined} aria-label={`备注 ${count} 条`}>
      <Icon name="note" />
      {count > 0 && count}
    </button>
  );
}

/** 前后的任务：只有状态符号，名称在鼠标停留时提示。 */
export function MiniTask({ task: { title, status }, onChoose }: { task: TaskBrief; onChoose: () => void }) {
  const text = `${title} · ${STATUS_TEXT[status]}`;
  return (
    <button type="button" className={styles.mini} data-status={status} data-tip={text} aria-label={text} onClick={onChoose}>
      <StatusMark status={status} plain />
    </button>
  );
}

export interface TaskNodeProps {
  task: TaskBrief & { priority: Priority; due: Ymd | null; description: string | null; reason: string | null; notes: number; links: number };
  today: Ymd;
  selected?: boolean;
  /** 选中的是从别处跳过来的，光圈散开一次（抽屉-13） */
  arrived?: boolean;
  onOpen: () => void;
  /** 右边的“+”，鼠标经过时出现 */
  plus?: ReactNode;
}

/** 有几条备注、几个关联，没有的不显示。 */
function Counts({ notes, links }: Pick<TaskNodeProps["task"], "notes" | "links">) {
  return (
    <>
      {notes > 0 && (
        <span aria-label={`备注 ${notes} 条`}>
          <Icon name="note" small />
          {notes}
        </span>
      )}
      {links > 0 && (
        <span aria-label={`关联 ${links} 个`}>
          <Icon name="link" small />
          {links}
        </span>
      )}
    </>
  );
}

/** 详情页先后图里的任务。 */
export function TaskNode({ task, today, selected = false, arrived = false, onOpen, plus }: TaskNodeProps) {
  const { title, status, priority, due, description, reason, notes, links } = task;
  const open = status !== "done";
  return (
    <div className={styles.task} data-status={status} data-kind="node" data-tall={Boolean(description) || undefined} data-selected={selected || undefined} data-arrived={arrived || undefined}>
      <button type="button" className={styles.title} data-cover onClick={onOpen}>
        {title}
      </button>
      {description && (
        <p className={styles.description} data-tip={description} onClick={onOpen}>
          {description}
        </p>
      )}
      <div className={styles.meta}>
        <Status status={status} reason={reason} onOpen={onOpen} />
        {open && priority === "high" && <span data-tone="danger">{PRIORITY_TEXT.high}</span>}
        <span className={styles.space} />
        {open && due && <span data-tone={dueState(due, today)}>{shortDay(due)}</span>}
        <Counts notes={notes} links={links} />
      </div>
      {plus && <span className={styles.plus}>{plus}</span>}
    </div>
  );
}

/** 收起来的已完成任务。 */
export function FoldedTasks({ count, onOpen }: { count: number; onOpen: () => void }) {
  return (
    <button type="button" className={styles.folded} data-tip={`收起了 ${count} 个已完成的任务，点击全部显示`} aria-label="显示已完成的任务" onClick={onOpen}>
      <Icon name="check" />
      {count}
    </button>
  );
}

export interface StreamNodeProps {
  stream: {
    /** 没起名时为 null */
    title: string | null;
    description: string | null;
    status: TaskStatus | "empty";
    done: number;
    total: number;
    notes: number;
    links: number;
  };
  selected?: boolean;
  arrived?: boolean;
  onOpen: () => void;
  /** 右上角的更多操作 */
  action?: ReactNode;
  /** 骑在右边线上的“+”，一直显示（详情-19） */
  plus?: ReactNode;
}

/** 任务流自己的节点：一块浅底，没有任务的白底和竖条，一眼能分开（详情-17）。 */
export function StreamNode({ stream, selected = false, arrived = false, onOpen, action, plus }: StreamNodeProps) {
  const { title, description, status, done, total, notes, links } = stream;
  const name = title ?? "未命名任务流";
  return (
    <header className={styles.stream} data-kind="stream" data-selected={selected || undefined} data-arrived={arrived || undefined}>
      <div className={styles.line}>
        <StatusMark status={status} />
        <h3>
          <button type="button" data-unnamed={title === null || undefined} data-tip={name} onClick={onOpen}>
            {name}
          </button>
        </h3>
        {action}
      </div>
      {description && (
        <p className={styles.description} data-tip={description}>
          {description}
        </p>
      )}
      <div className={styles.facts}>
        <span>
          {done}/{total}
        </span>
        <Counts notes={notes} links={links} />
      </div>
      {plus && (
        <span className={styles.plus} data-always>
          {plus}
        </span>
      )}
    </header>
  );
}
