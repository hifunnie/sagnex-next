import { type ReactNode, useId, useLayoutEffect, useRef } from "react";
import { IconButton } from "./Button";
import styles from "./Dialog.module.css";
import { createStore } from "@/base/store";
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

/** 件-8：弹窗。需要时才放到页面上，拿掉就是关闭。 */
export function Dialog({ title, onClose, footer, children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const pressed = useRef(false);
  const id = useId();
  useEscape(true, onClose);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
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
      aria-labelledby={id}
      onCancel={(event) => event.preventDefault()}
      // 在里面按下、拖到外面松开，例如选文字，不算点外面。
      onPointerDown={(event) => (pressed.current = event.target === ref.current)}
      onClick={(event) => {
        if (event.target === ref.current && pressed.current) onClose();
      }}
    >
      <div className={styles.box}>
        <header className={styles.head}>
          <h2 id={id}>{title}</h2>
          <IconButton icon="close" label="关闭" onClick={onClose} />
        </header>
        <div className={styles.body}>{children}</div>
        {footer && <footer className={styles.foot}>{footer}</footer>}
      </div>
    </dialog>
  );
}
