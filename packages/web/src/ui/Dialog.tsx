import { type ReactNode, useId, useLayoutEffect, useRef } from "react";
import { IconButton } from "./Button";
import styles from "./Dialog.module.css";
import { Icon, type IconName } from "./Icon";
import { createStore } from "@/base/store";
import { type ListProps, List } from "./List";
import { closePopovers } from "./Popover";
import { useEscape } from "./use-escape";

/** 打开着的弹窗，最上面的在最后。弹窗外的内容点不到，所以提示要放进最上面的弹窗里。 */
export const openDialogs = createStore<readonly HTMLElement[]>([]);

export interface DialogProps {
  title: string;
  onClose: () => void;
  /** 标题下面的一行小字，例如现在的情况 */
  about?: string;
  /** 那行小字写的是出了什么问题 */
  problem?: boolean;
  /** 标题右边、关闭按钮前面的按钮 */
  actions?: ReactNode;
  /** 宽一些，高度固定，里面换页时大小不变 */
  wide?: boolean;
  /** 底部的按钮 */
  footer?: ReactNode;
  children: ReactNode;
}

interface ModalProps {
  onClose: () => void;
  /** 标题的编号，或者直接写名称 */
  named: { "aria-labelledby": string } | { "aria-label": string };
  /** high 靠上、宽一些，搜索用；tabs 和 wide 高度固定，换页时大小不变 */
  shape?: "high" | "tabs" | "wide" | undefined;
  children: ReactNode;
}

/** 弹窗的外壳：打开、关闭、Esc 和点外面都在这里。 */
function Modal({ onClose, named, shape, children }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const pressed = useRef(false);
  useEscape(true, onClose);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    closePopovers();
    el.showModal();
    openDialogs.set([...openDialogs.get(), el]);
    if (shape !== "tabs" && shape !== "wide") el.querySelector<HTMLElement>("input, textarea, [data-start]")?.focus();
    return () => {
      openDialogs.set(openDialogs.get().filter((other) => other !== el));
      // 浏览器会把光标还给打开弹窗之前的位置。
      el.close();
    };
  }, [shape]);

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      {...named}
      data-shape={shape}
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
export function Dialog({ title, about, problem = false, actions, wide = false, onClose, footer, children }: DialogProps) {
  const id = useId();
  return (
    <Modal onClose={onClose} named={{ "aria-labelledby": id }} shape={wide ? "wide" : undefined}>
      <header className={styles.head}>
        <div>
          <h2 id={id}>{title}</h2>
          {about && <small data-problem={problem || undefined}>{about}</small>}
        </div>
        {actions}
        <IconButton icon="close" label="关闭" onClick={onClose} />
      </header>
      <div className={styles.body}>{children}</div>
      {footer && <footer className={styles.foot}>{footer}</footer>}
    </Modal>
  );
}

export interface TabDialogProps<T extends string> {
  /** 整个弹窗的名称。每一页的标题是那一页的名称 */
  title: string;
  value: T;
  tabs: readonly { value: T; text: string; icon: IconName }[];
  onChange: (value: T) => void;
  onClose: () => void;
  children: ReactNode;
}

/** 分成几页的弹窗，左边换页，窄屏时在上面。设置用。 */
export function TabDialog<T extends string>({ title, value, tabs, onChange, onClose, children }: TabDialogProps<T>) {
  return (
    <Modal onClose={onClose} named={{ "aria-label": title }} shape="tabs">
      <div className={styles.tabs}>
        <nav aria-label={title}>
          {tabs.map((tab) => (
            <button key={tab.value} type="button" aria-current={tab.value === value ? "page" : undefined} onClick={() => onChange(tab.value)}>
              <Icon name={tab.icon} />
              {tab.text}
            </button>
          ))}
        </nav>
        <div className={styles.box}>
          <header className={styles.head}>
            <h2>{tabs.find((tab) => tab.value === value)?.text}</h2>
            <IconButton icon="close" label="关闭" onClick={onClose} />
          </header>
          <div className={styles.body}>{children}</div>
        </div>
      </div>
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
    <Modal onClose={onClose} named={{ "aria-label": title }} shape="high">
      <List {...list} groups={[]} onDone={onClose} onNext={() => undefined} />
    </Modal>
  );
}
