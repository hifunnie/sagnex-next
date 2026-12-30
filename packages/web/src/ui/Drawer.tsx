import { type ReactNode, type RefObject, useEffect, useEffectEvent, useRef } from "react";
import { IconButton } from "./Button";
import styles from "./Drawer.module.css";
import { Icon, type IconName } from "./Icon";
import { useEscape } from "./use-escape";

const OPEN_LAYER = '[role="dialog"]:popover-open, dialog[open]';
const NOT_BLANK = "button, a, input, textarea, [popover], dialog, [data-kind]";

/** 抽屉-4：点空白处关闭。点在按钮上、正在选文字、或者只是为了关掉浮层时不算。 */
function useBlankClick(root: RefObject<HTMLElement | null>, onBlank: () => void) {
  const handle = useEffectEvent(onBlank);
  useEffect(() => {
    let layered = false;
    const onDown = () => (layered = document.querySelector(OPEN_LAYER) !== null);
    const onClick = ({ target }: MouseEvent) => {
      const el = target as Element;
      const selecting = window.getSelection()?.isCollapsed === false;
      if (!layered && !selecting && !el.closest(NOT_BLANK) && !root.current?.contains(el)) handle();
    };
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("click", onClick);
    };
  }, [root]);
}

export interface DrawerProps {
  /** 给读屏软件用的名称，例如“任务详情” */
  label: string;
  icon: IconName;
  head: ReactNode;
  /** 标题条右边的“···” */
  menu?: ReactNode;
  /** 正在看哪一项。换了一项时从头显示 */
  itemId: string;
  /** 有新值时，光标放进名称里 */
  editName: object | null;
  onClose: () => void;
  children: ReactNode;
}

/** 右边的抽屉。打开后光标移进来，关闭后回到原来的位置。 */
export function Drawer({ label, icon, head, menu, itemId, editName, onClose, children }: DrawerProps) {
  const root = useRef<HTMLElement>(null);
  const opener = useRef<Element | null>(null);
  useEscape(true, onClose);
  useBlankClick(root, onClose);

  useEffect(() => {
    if (!root.current?.contains(document.activeElement)) opener.current = document.activeElement;
    root.current?.focus({ preventScroll: true });
  }, [itemId]);
  useEffect(() => {
    if (editName) root.current?.querySelector<HTMLElement>("textarea[data-title]")?.focus({ preventScroll: true });
  }, [editName]);
  useEffect(
    () => () => {
      const lost = document.activeElement === document.body;
      if (lost && opener.current instanceof HTMLElement) opener.current.focus({ preventScroll: true });
    },
    [],
  );

  return (
    <aside ref={root} tabIndex={-1} className={styles.drawer} aria-label={label}>
      <header className={styles.head}>
        <Icon name={icon} />
        <span className={styles.name}>{head}</span>
        {menu}
        <IconButton icon="close" label="关闭" onClick={onClose} />
      </header>
      <div key={itemId} className={styles.body}>
        {children}
      </div>
    </aside>
  );
}

/** 抽屉里的一段：小标题、数量、右边的按钮。 */
export function DrawerSection({ title, count = 0, action, children }: { title: string; count?: number; action?: ReactNode; children: ReactNode }) {
  return (
    <section className={styles.section} aria-label={title}>
      <header>
        <h3>{title}</h3>
        {count > 0 && <span className={styles.count}>{count}</span>}
        <span className={styles.space} />
        {action}
      </header>
      {children}
    </section>
  );
}

/** 可以展开的一段，默认收起。 */
export function DrawerFold({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  return (
    <details className={styles.section} aria-label={title}>
      <summary>
        <Icon name="right" small />
        {title}
        {count > 0 && <span className={styles.count}>{count}</span>}
      </summary>
      {children}
    </details>
  );
}

/** 左边名称、右边内容的一行。 */
export function FieldRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={styles.row}>
      <span>{label}</span>
      <div>{children}</div>
    </div>
  );
}

/** 一条相关的内容：点左边打开它，右边是能做的事。 */
export function LinkRow({ lead, text, sub, onOpen, children }: { lead: ReactNode; text: string; sub?: string; onOpen: () => void; children?: ReactNode }) {
  return (
    <div className={styles.link}>
      <button type="button" onClick={onOpen}>
        {lead}
        <span>
          <span className={styles.text}>{text}</span>
          {sub && <small className={styles.text}>{sub}</small>}
        </span>
      </button>
      {children}
    </div>
  );
}

/** 一次变化：左边状态符号，用竖线连到更早的一次。 */
export function RecordRow({ lead, title, when, children }: { lead: ReactNode; title: string; when: string; children: ReactNode }) {
  return (
    <div className={styles.record}>
      {lead}
      <div>
        <b>{title}</b> <small>{when}</small>
        {children}
      </div>
    </div>
  );
}

export const Hint = ({ children }: { children: ReactNode }) => <p className={styles.hint}>{children}</p>;

/** 并排放的几样小东西，放不下就换行。 */
export const Inline = ({ children }: { children: ReactNode }) => <div className={styles.inline}>{children}</div>;
