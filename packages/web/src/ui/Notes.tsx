import type { Ymd } from "@sagnex/domain";
import { type ReactNode, useRef } from "react";
import { formatMoment } from "@/design";
import { Button } from "./Button";
import { TextArea } from "./Fields";
import styles from "./Notes.module.css";
import { Popover } from "./Popover";
import { NoteButton } from "./Task";
import { useUnsaved } from "./unsaved";
import { useEscape } from "./use-escape";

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
  /** 每条备注右上角的按钮 */
  actions?: (note: NoteInfo) => ReactNode;
  /** 放在别的内容中间，自己不留白、不滚动 */
  bare?: boolean;
}

/** 正在写的一条备注。由页面保管和保存。 */
export interface NoteWriter {
  /** 没在写时为 null */
  text: string | null;
  start: () => void;
  change: (text: string) => void;
  cancel: () => void;
  save: () => void;
}

const isFilled = ({ text }: NoteWriter) => (text ?? "").trim() !== "";

/** 已有的备注，先时间后内容，新的在前。改过的写“已修改”（备注-2）。 */
export function NoteList({ notes, today, actions, bare = false }: NoteListProps) {
  if (notes.length === 0) return <p className={styles.empty}>还没有备注</p>;
  return (
    <ul className={styles.notes} data-bare={bare || undefined}>
      {notes.map((note) => (
        <li key={note.id}>
          <header>
            <small>
              {formatMoment(note.createdAt, today)}
              {note.updatedAt && " · 已修改"}
            </small>
            {actions?.(note)}
          </header>
          <p>{note.content}</p>
        </li>
      ))}
    </ul>
  );
}

const Input = ({ writer, placeholder }: { writer: NoteWriter; placeholder: string }) => (
  <TextArea label="新备注" hideLabel focused value={writer.text ?? ""} onChange={writer.change} onSubmit={writer.save} placeholder={placeholder} />
);

const Actions = ({ writer }: { writer: NoteWriter }) => (
  <>
    <Button small onClick={writer.cancel}>
      取消
    </Button>
    <Button small kind="primary" disabled={!isFilled(writer)} onClick={writer.save}>
      保存
    </Button>
  </>
);

function Composer({ writer }: { writer: NoteWriter }) {
  const root = useRef<HTMLDivElement>(null);
  useEscape(true, writer.cancel);
  useUnsaved(isFilled(writer), root);
  return (
    <div ref={root} className={styles.composer}>
      <Input writer={writer} placeholder="随手记一句" />
      <div className={styles.send}>
        <small>Ctrl + 回车保存</small>
        <Actions writer={writer} />
      </div>
    </div>
  );
}

/** 抽屉里的备注：先是已有的，点“写备注”才出现输入框（抽屉-9）。 */
export function NotesBox({ writer, ...list }: NoteListProps & { writer: NoteWriter }) {
  return (
    <div className={styles.box}>
      {writer.text !== null && <Composer writer={writer} />}
      {(list.notes.length > 0 || writer.text === null) && <NoteList {...list} bare />}
    </div>
  );
}

/** 备注按钮：鼠标停着就能看，点一下固定住，点“写备注”才能写（聚焦-12）。还没有备注时，点按钮就直接写。 */
export function NotesPopover({ notes, today, writer }: Pick<NoteListProps, "notes" | "today"> & { writer: NoteWriter }) {
  const writing = writer.text !== null;
  return (
    <Popover
      title="备注"
      side="end"
      beside='[data-kind="focal"]'
      hover={notes.length > 0}
      unsaved={isFilled(writer)}
      onClosed={writer.cancel}
      trigger={({ onClick, ...props }) => (
        <NoteButton
          {...props}
          count={notes.length}
          onClick={() => {
            if (notes.length === 0) writer.start();
            onClick();
          }}
        />
      )}
      head={
        <>
          <span className={styles.title}>备注 {notes.length > 0 && notes.length}</span>
          {writing ? (
            <Actions writer={writer} />
          ) : (
            <Button small icon="edit" onClick={writer.start}>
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
              <Input writer={writer} placeholder={matchMedia("(hover: none)").matches ? "随手记一句" : "随手记一句，Ctrl + 回车保存"} />
            </div>
          )}
          {(notes.length > 0 || !writing) && <NoteList notes={notes} today={today} />}
        </div>
      )}
    </Popover>
  );
}
