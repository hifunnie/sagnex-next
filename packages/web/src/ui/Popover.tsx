import { type ReactNode, type RefObject, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { place, type Side } from "./place";
import styles from "./Popover.module.css";
import { useEscape } from "./use-escape";

/** 要原样传给触发按钮的属性。 */
export interface TriggerProps {
  onClick: () => void;
  "aria-expanded": boolean;
  "aria-controls": string;
}

export interface PopoverProps {
  /** 触发按钮，必须是一个 button */
  trigger: (props: TriggerProps) => ReactNode;
  /** 浮层的名称，也是标题条上的字 */
  title: string;
  /** 标题条里放别的内容，例如日历的月份 */
  head?: ReactNode;
  side?: Side;
  /** 触发按钮占满一行 */
  wide?: boolean;
  children: (close: () => void) => ReactNode;
}

interface OpenLayer {
  root: HTMLElement;
  close: () => void;
}

/** 正在打开的浮层。只有写在另一个浮层里面的，才会叠着打开。 */
const layers: OpenLayer[] = [];

/** 打开弹窗时，外面的浮层都收起来。 */
export const closePopovers = () => [...layers].forEach((layer) => layer.close());

/** 件-12：同一时间只开一个浮层。 */
function useOnlyOne(open: boolean, root: RefObject<HTMLElement | null>, close: () => void) {
  useEffect(() => {
    if (!open || !root.current) return;
    const layer = { root: root.current, close };
    layers.filter((other) => !other.root.contains(layer.root)).forEach((other) => other.close());
    layers.push(layer);
    return () => void layers.splice(layers.indexOf(layer), 1);
  }, [open, root, close]);
}

function usePosition(open: boolean, side: Side | undefined, root: RefObject<HTMLElement | null>, panel: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const el = panel.current;
    const anchor = root.current?.querySelector("button");
    if (!open || !el || !anchor) return;
    const update = () => {
      const view = { width: document.documentElement.clientWidth, height: window.innerHeight };
      const { left, top } = place(anchor.getBoundingClientRect(), { width: el.offsetWidth, height: el.offsetHeight }, view, side);
      el.style.setProperty("--at-left", `${left}px`);
      el.style.setProperty("--at-top", `${top}px`);
    };
    el.showPopover();
    update();
    const resized = new ResizeObserver(update);
    resized.observe(el);
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      resized.disconnect();
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [open, side, root, panel]);
}

/** 打开后光标放在哪里：输入框、已选中的一项、第一个按钮。 */
const FIRST = ["input, textarea", '[aria-checked="true"]', "[data-start]", "button"];

function focusInside(panel: HTMLElement): void {
  const target = FIRST.map((selector) => panel.querySelector<HTMLElement>(selector)).find((el) => el !== null);
  (target ?? panel).focus({ preventScroll: true });
}

/** 全站唯一的浮层。位置、只开一个、Esc、点外面关闭、关闭后回到原处都在这里。 */
export function Popover({ trigger, title, head, side, wide = false, children }: PopoverProps) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLSpanElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [dismiss] = useState(() => () => setOpen(false));
  const id = useId();
  usePosition(open, side, root, panel);
  useOnlyOne(open, root, dismiss);

  const close = () => {
    dismiss();
    if (document.getElementById(id)?.contains(document.activeElement)) {
      document.querySelector<HTMLElement>(`[aria-controls="${id}"]`)?.focus({ preventScroll: true });
    }
  };
  useEscape(open, close);

  useEffect(() => {
    if (!open) return;
    const onOutside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) dismiss();
    };
    document.addEventListener("pointerdown", onOutside);
    return () => document.removeEventListener("pointerdown", onOutside);
  }, [open, dismiss]);

  // 换成另一个列表时标题会变，光标也要重新放好。
  useEffect(() => {
    if (open && panel.current) focusInside(panel.current);
  }, [open, title]);

  return (
    <span ref={root} className={styles.root} data-wide={wide || undefined}>
      {trigger({ onClick: () => (open ? close() : setOpen(true)), "aria-expanded": open, "aria-controls": id })}
      {open && (
        <div ref={panel} id={id} popover="manual" role="dialog" aria-label={title} tabIndex={-1} className={styles.panel}>
          <div className={styles.head}>{head ?? title}</div>
          {children(close)}
        </div>
      )}
    </span>
  );
}
