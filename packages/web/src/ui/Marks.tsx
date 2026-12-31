import { dueState, type Priority, type TagColor, type Ymd } from "@sagnex/domain";
import type { ReactNode } from "react";
import { formatDue, PRIORITY_TEXT, STATUS_TEXT, type WorkStatus } from "@/design";
import styles from "./Marks.module.css";

const SHAPES: Record<WorkStatus, ReactNode> = {
  todo: <circle cx="7" cy="7" r="4.4" strokeWidth="1.7" />,
  in_progress: (
    <>
      <circle cx="7" cy="7" r="6.5" className={styles.halo} />
      <circle cx="7" cy="7" r="3.6" className={styles.dot} />
    </>
  ),
  paused: <path d="M4.7 3v8M9.3 3v8" strokeWidth="2.4" />,
  done: <path d="m2.5 7.4 3 3 6-6.7" strokeWidth="2.2" />,
  empty: <circle cx="7" cy="7" r="4.4" strokeWidth="1.5" strokeDasharray="2 2" />,
};

/** 状态符号，全站只有这几个。旁边已经有状态文字时，设 plain，读屏软件就不会念两遍。 */
export function StatusMark({ status, plain = false }: { status: WorkStatus; plain?: boolean }) {
  const label = plain ? { "aria-hidden": true } : { role: "img", "aria-label": STATUS_TEXT[status] };
  return (
    <svg className={styles.mark} data-status={status} viewBox="0 0 14 14" {...label}>
      {SHAPES[status]}
    </svg>
  );
}

/** tip 是鼠标停留时的补充，例如为什么改成这个状态。 */
export function StatusChip({ status, tip }: { status: WorkStatus; tip?: string | null }) {
  return (
    <span className={styles.chip} data-status={status} data-tip={tip ?? undefined}>
      <StatusMark status={status} plain />
      {STATUS_TEXT[status]}
    </span>
  );
}

export type ChipTone = "plain" | "danger" | "near";

export function Chip({ tone = "plain", children }: { tone?: ChipTone; children: ReactNode }) {
  return (
    <span className={styles.chip} data-tone={tone}>
      {children}
    </span>
  );
}

const DUE_TONE = { overdue: "danger", soon: "near", later: "plain" } as const;

export function DueChip({ due, today, done = false }: { due: Ymd; today: Ymd; done?: boolean }) {
  return <Chip tone={done ? "plain" : DUE_TONE[dueState(due, today)]}>{formatDue(due, today, done)}</Chip>;
}

export function PriorityChip({ priority }: { priority: Priority }) {
  return <Chip tone={priority === "high" ? "danger" : "plain"}>{PRIORITY_TEXT[priority]}</Chip>;
}

export interface TagInfo {
  id: string;
  name: string;
  color: TagColor;
}

export function TagChip({ name, color }: Pick<TagInfo, "name" | "color">) {
  return (
    <span className={styles.tag} data-color={color}>
      {name}
    </span>
  );
}

/** 点一下选上，再点一下取消的标签。 */
export function TagChoices({ tags, value, onChange, children }: { tags: readonly TagInfo[]; value: readonly string[]; onChange: (ids: string[]) => void; children?: ReactNode }) {
  return (
    <div role="group" aria-label="标签" className={styles.choices}>
      {tags.map(({ id, name, color }) => {
        const on = value.includes(id);
        return (
          <button key={id} type="button" className={styles.tag} data-color={color} aria-pressed={on} onClick={() => onChange(on ? value.filter((other) => other !== id) : [...value, id])}>
            {name}
          </button>
        );
      })}
      {children}
    </div>
  );
}

/** 选颜色时用的圆点。 */
export function ColorDot({ color }: { color: TagColor }) {
  return <span className={styles.colorDot} data-color={color} aria-hidden="true" />;
}

const MAX_TAGS = 4;

/** 一行标签，放不下的收成“+N”。 */
export function TagRow({ tags, max = MAX_TAGS, children }: { tags: readonly TagInfo[]; max?: number; children?: ReactNode }) {
  const rest = tags.slice(max);
  return (
    <div className={styles.tags}>
      {children}
      {tags.slice(0, max).map((tag) => (
        <TagChip key={tag.id} {...tag} />
      ))}
      {rest.length > 0 && (
        <span className={styles.chip} data-tone="plain" data-tip={rest.map((tag) => tag.name).join("、")}>
          +{rest.length}
        </span>
      )}
    </div>
  );
}

export function Count({ children }: { children: number }) {
  return <span className={styles.count}>{children}</span>;
}

export function Key({ children }: { children: string }) {
  return <kbd className={styles.key}>{children}</kbd>;
}
