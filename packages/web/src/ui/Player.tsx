import { type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import type { WorkStatus } from "@/design";
import { Icon } from "./Icon";
import { StatusMark } from "./Marks";
import styles from "./Player.module.css";

const DAY_MS = 86_400_000;

export interface TimeTrackProps {
  start: number;
  end: number;
  at: number;
  /** 现在的日期，给读屏软件念 */
  text: string;
  /** 条下面的小点：那天有完成或暂停 */
  marks: readonly { id: string; at: number; status: "done" | "paused" }[];
  onSeek: (at: number) => void;
}

/** 过去-7：时间条。拖动时停在任意时刻，左右键一次走一天。 */
export function TimeTrack({ start, end, at, text, marks, onSeek }: TimeTrackProps) {
  const partOf = (time: number) => `${((time - start) / (end - start)) * 100}%`;
  const onKeyDown = (event: KeyboardEvent) => {
    const days = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[event.key];
    if (!days) return;
    event.preventDefault();
    onSeek(Math.max(start, Math.min(end, at + days * DAY_MS)));
  };
  return (
    <div className={styles.track}>
      <input
        type="range"
        aria-label="时间"
        aria-valuetext={text}
        min={start}
        max={end}
        step="any"
        value={at}
        style={{ "--at-part": partOf(at) } as CSSProperties}
        onChange={(event) => onSeek(event.target.valueAsNumber)}
        onKeyDown={onKeyDown}
      />
      <div className={styles.marks} aria-hidden="true">
        {marks.map((mark) => (
          <i key={mark.id} data-status={mark.status} style={{ left: partOf(mark.at) }} />
        ))}
      </div>
    </div>
  );
}

/** 下方的播放条。窄屏时 children 里的收起来，只留播放、时间条和日期（通-4）。 */
export function Player({ playing, onToggle, track, date, children }: { playing: boolean; onToggle: () => void; track: ReactNode; date: string; children: ReactNode }) {
  return (
    <div role="group" aria-label="播放" className={styles.player}>
      <button type="button" className={styles.play} aria-label={playing ? "暂停" : "播放"} onClick={onToggle}>
        <Icon name={playing ? "pause" : "play"} />
      </button>
      {track}
      <b className={styles.date}>{date}</b>
      <div className={styles.extra}>{children}</div>
    </div>
  );
}

export interface CaptionProps {
  /** 例如“完成”。没有事情时不写 */
  verb?: string;
  status?: WorkStatus | null;
  title?: string;
  /** 原因、备注，或没有事情时的说明 */
  text?: string | null;
}

/** 过去-8：时间条上方的一行字幕。 */
export function Caption({ verb, status, title, text, children }: CaptionProps & { children?: ReactNode }) {
  return (
    <p className={styles.caption}>
      {verb && <b data-status={status ?? undefined}>{verb}</b>}
      {title && <b className={styles.title}>{title}</b>}
      {text && <span className={styles.text}>{text}</span>}
      {children && <span>{children}</span>}
    </p>
  );
}

/** 几种状态各有多少。 */
export function Tally({ items }: { items: readonly { status: WorkStatus; text: string }[] }) {
  return (
    <ul className={styles.tally} aria-label="当时的数量">
      {items.map(({ status, text }) => (
        <li key={status}>
          <StatusMark status={status} plain />
          {text}
        </li>
      ))}
    </ul>
  );
}
