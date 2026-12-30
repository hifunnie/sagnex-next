import type { Ymd } from "@sagnex/domain";
import { type ReactNode, useState } from "react";
import { formatMoment } from "@/design";
import { Button } from "./Button";
import { TextArea } from "./Fields";
import styles from "./Notes.module.css";
import { Popover } from "./Popover";
import { NoteButton } from "./Task";

export interface NoteInfo {
  id: string;
  content: string;
  createdAt: string;
  /** 改过时才有 */
  updatedAt: string | null;
}

export interface NoteListProps {
  notes: readonly NoteInfo[];
  today: Ymd;
  /** 每条备注右下角的按钮 */
  actions?: (note: NoteInfo) => ReactNode;
}

/** 已有的备注，新的在前。改过的写“已修改”（备注-2）。 */
export function NoteList({ notes, today, actions }: NoteListProps) {
  if (notes.length === 0) return <p className={styles.empty}>还没有备注</p>;
  return (
    <ul className={styles.notes}>
      {notes.map((note) => (
        <li key={note.id}>
          <p>{note.content}</p>
          <footer>
            <small>
              {formatMoment(note.createdAt, today)}
              {note.updatedAt && " · 已修改"}
            </small>
            {actions?.(note)}
          </footer>
        </li>
      ))}
    </ul>
  );
}

export interface NotesPopoverProps {
  notes: readonly NoteInfo[];
  today: Ymd;
  /** 正在写的内容。由页面保管，关掉浮层也不会丢 */
  draft: string;
  onDraft: (text: string) => void;
  onSave: () => void;
}

/** 抽屉里的备注：上面随时可以写，下面是已有的（抽屉-9）。 */
export function NotesBox({ draft, onDraft, onSave, editable, ...list }: NoteListProps & Omit<NotesPopoverProps, "notes" | "today"> & { editable: boolean }) {
  return (
    <div className={styles.box}>
      {editable && (
        <>
          <TextArea label="新备注" hideLabel value={draft} onChange={onDraft} onSubmit={onSave} placeholder="随手记一句" />
          <div className={styles.send}>
            <small>Ctrl + 回车保存</small>
            <Button small kind="primary" disabled={draft.trim() === ""} onClick={onSave}>
              保存备注
            </Button>
          </div>
        </>
      )}
      {(list.notes.length > 0 || !editable) && <NoteList {...list} />}
    </div>
  );
}

/** 备注按钮：点开先看已有的，再点“写备注”（聚焦-12）。还没有备注，或上次没写完时，直接可以写。 */
export function NotesPopover({ notes, today, draft, onDraft, onSave }: NotesPopoverProps) {
  const [asked, setAsked] = useState(false);
  const writing = asked || draft !== "" || notes.length === 0;
  return (
    <Popover
      title="备注"
      side="end"
      trigger={({ onClick, ...props }) => (
        <NoteButton
          {...props}
          count={notes.length}
          onClick={() => {
            setAsked(false);
            onClick();
          }}
        />
      )}
      head={
        <>
          <span className={styles.title}>备注 {notes.length > 0 && notes.length}</span>
          {writing ? (
            <Button small kind="primary" disabled={draft.trim() === ""} onClick={onSave}>
              保存
            </Button>
          ) : (
            <Button small icon="edit" onClick={() => setAsked(true)}>
              写备注
            </Button>
          )}
        </>
      }
    >
      {() => (
        <div className={styles.panel}>
          {writing && (
            <div className={styles.write}>
              <TextArea label="新备注" hideLabel focused value={draft} onChange={onDraft} onSubmit={onSave} placeholder="随手记一句，Ctrl + 回车保存" />
            </div>
          )}
          <NoteList notes={notes} today={today} />
        </div>
      )}
    </Popover>
  );
}
