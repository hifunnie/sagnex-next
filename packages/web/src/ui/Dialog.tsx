import { type ReactNode, useId, useLayoutEffect, useRef } from "react";
import { IconButton } from "./Button";
import styles from "./Dialog.module.css";
import { createStore } from "@/base/store";
import { type ListProps, List } from "./List";
import { closePopovers } from "./Popover";
import { useEscape } from "./use-escape";

/** 打开着的弹窗，最上面的在最后。弹窗外的内容点不到，所以提示要放进最上面的弹窗里。 */
export const openDialogs = createStore<readonly HTMLElement[]>([]);

export interface DialogProps {
  title: string;
  onClose: () => void;
  /** 底部的按钮 */
  footer?: ReactNode;
  children: ReactNode;
}

interface ModalProps {
  onClose: () => void;
  /** 标题的编号，或者直接写名称 */
  named: { "aria-labelledby": string } | { "aria-label": string };
  /** 靠上、宽一些，搜索用 */
  high?: boolean;
  children: ReactNode;
}

/** 弹窗的外壳：打开、关闭、Esc 和点外面都在这里。 */
function Modal({ onClose, named, high, children }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const pressed = useRef(false);
  useEscape(true, onClose);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    closePopovers();
    el.showModal();
    openDialogs.set([...openDialogs.get(), el]);
    el.querySelector<HTMLElement>("input, textarea")?.focus();
    return () => {
      openDialogs.set(openDialogs.get().filter((other) => other !== el));
      // 浏览器会把光标还给打开弹窗之前的位置。
      el.close();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      {...named}
      data-high={high}
      onCancel={(event) => event.preventDefault()}
      // 在里面按下、拖到外面松开，例如选文字，不算点外面。
      onPointerDown={(event) => (pressed.current = event.target === ref.current)}
      onClick={(event) => {
        if (event.target === ref.current && pressed.current) onClose();
      }}
    >
      <div className={styles.box}>{children}</div>
    </dialog>
  );
}

/** 件-8：弹窗。需要时才放到页面上，拿掉就是关闭。 */
export function Dialog({ title, onClose, footer, children }: DialogProps) {
  const id = useId();
  return (
    <Modal onClose={onClose} named={{ "aria-labelledby": id }}>
      <header className={styles.head}>
        <h2 id={id}>{title}</h2>
        <IconButton icon="close" label="关闭" onClick={onClose} />
      </header>
      <div className={styles.body}>{children}</div>
      {footer && <footer className={styles.foot}>{footer}</footer>}
    </Modal>
  );
}

export interface FinderProps extends Required<Pick<ListProps, "find" | "search">> {
  title: string;
  onClose: () => void;
}

/** 搜索弹窗：上面输入，下面是结果。 */
export function Finder({ title, onClose, ...list }: FinderProps) {
  return (
    <Modal onClose={onClose} named={{ "aria-label": title }} high>
      <List {...list} groups={[]} onDone={onClose} onNext={() => undefined} />
    </Modal>
  );
}
