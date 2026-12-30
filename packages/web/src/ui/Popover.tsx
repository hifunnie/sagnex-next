import { type PointerEvent as PointerOver, type ReactNode, type RefObject, useEffect, useEffectEvent, useId, useLayoutEffect, useRef, useState } from "react";
import { place, type Side } from "./place";
import styles from "./Popover.module.css";
import { useEscape } from "./use-escape";
import { useUnsaved } from "./unsaved";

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
  /** 鼠标停在按钮上就先显示，移开收起；点一下固定住 */
  hover?: boolean;
  /** 里面有没保存的内容，点外面不关闭 */
  unsaved?: boolean;
  /** 收起之后做什么 */
  onClosed?: () => void;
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
      const view = { width: document.body.clientWidth, height: window.innerHeight };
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

/** 收起、鼠标停着时先看看、固定住 */
type Openness = "closed" | "peek" | "pinned";
const PEEK_MS = 180;
/** 鼠标从按钮移到浮层要经过一条缝，等一下再收起 */
const LEAVE_MS = 240;

/** 鼠标停留时先显示。已经开着别的浮层时不打扰。 */
function usePeek(setState: (next: (now: Openness) => Openness) => void) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const later = (from: Openness, to: Openness, ms: number) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (to === "closed" || layers.length === 0) setState((now) => (now === from ? to : now));
    }, ms);
  };
  return {
    onPointerEnter: (event: PointerOver) => event.pointerType === "mouse" && later("closed", "peek", PEEK_MS),
    onPointerLeave: () => later("peek", "closed", LEAVE_MS),
    onPointerDown: () => clearTimeout(timer.current),
  };
}

/** 全站唯一的浮层。位置、只开一个、Esc、点外面关闭、关闭后回到原处都在这里。 */
export function Popover({ trigger, title, head, side, wide = false, hover = false, unsaved = false, onClosed, children }: PopoverProps) {
  const [state, setState] = useState<Openness>("closed");
  const open = state !== "closed";
  const pinned = state === "pinned";
  const root = useRef<HTMLSpanElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [dismiss] = useState(() => () => setState("closed"));
  const id = useId();
  usePosition(open, side, root, panel);
  useOnlyOne(open, root, dismiss);
  useUnsaved(unsaved, root);
  const peek = usePeek(setState);
  const afterClosed = useEffectEvent(() => onClosed?.());
  useEffect(() => {
    if (open) return () => afterClosed();
  }, [open]);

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
    if (pinned && panel.current) focusInside(panel.current);
  }, [pinned, title]);

  return (
    <span ref={root} className={styles.root} data-wide={wide || undefined} {...(hover && peek)}>
      {trigger({ onClick: () => (!pinned ? setState("pinned") : unsaved || close()), "aria-expanded": open, "aria-controls": id })}
      {open && (
        <div ref={panel} id={id} popover="manual" role="dialog" aria-label={title} tabIndex={-1} className={styles.panel} onPointerDown={() => setState("pinned")}>
          <div className={styles.head}>{head ?? title}</div>
          {children(close)}
        </div>
      )}
    </span>
  );
}

/** 浮层里不是列表的内容：四周留白，太长时自己滚动。foot 固定在最下面。 */
export const PopoverBody = ({ children, foot }: { children: ReactNode; foot?: ReactNode }) => (
  <>
    <div className={styles.body}>{children}</div>
    {foot && <div className={styles.foot}>{foot}</div>}
  </>
);
