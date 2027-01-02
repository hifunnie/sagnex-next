import { type PointerEvent as PointerOver, type ReactNode, type RefObject, useEffect, useEffectEvent, useId, useLayoutEffect, useRef, useState } from "react";
import { type Edge, edgeFor, mostAt, place, placeAt, placeClear, type Side } from "./place";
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
  /** 触发按钮，必须是一个 button。用了 clear 时可以是一整块 */
  trigger: (props: TriggerProps) => ReactNode;
  /** 浮层的名称，也是标题条上的字 */
  title: string;
  /** 标题条里放别的内容，例如日历的月份 */
  head?: ReactNode;
  side?: Side;
  /** 里面自己有完整的样子（例如一张卡片），不加标题条，放在旁边。clear 给出尽量不要挡住的东西 */
  clear?: () => readonly Element[];
  /** 不挡住按钮所在的这一整块（聚焦-16），写它的选择器 */
  beside?: string;
  /** 触发按钮占满一行 */
  wide?: boolean;
  /** 鼠标停在按钮上就先显示，移开收起；点一下固定住 */
  hover?: boolean;
  /** 鼠标由别处接管时（画布），由它告诉鼠标在不在按钮上 */
  near?: boolean;
  /** 收起、先看看、固定住，变化时告诉外面 */
  onState?: (state: Openness) => void;
  /** 里面有没保存的内容，点外面不关闭 */
  unsaved?: boolean;
  /** 收起之后做什么 */
  onClosed?: () => void;
  children: (close: () => void) => ReactNode;
}

interface OpenLayer {
  root: HTMLElement;
  /** 只是停着看看，换到别处时可以直接让开 */
  peeking: boolean;
  close: () => void;
}

/** 正在打开的浮层。只有写在另一个浮层里面的，才会叠着打开。 */
const layers: OpenLayer[] = [];

/** 打开弹窗时，外面的浮层都收起来。 */
export const closePopovers = () => [...layers].forEach((layer) => layer.close());

/** 有没有固定住的浮层。 */
export const isPinned = () => layers.some((layer) => !layer.peeking);

/** 件-12：同一时间只开一个浮层。 */
function useOnlyOne(state: Openness, root: RefObject<HTMLElement | null>, close: () => void) {
  useEffect(() => {
    if (state === "closed" || !root.current) return;
    const layer = { root: root.current, peeking: state === "peek", close };
    layers.filter((other) => !other.root.contains(layer.root)).forEach((other) => other.close());
    layers.push(layer);
    return () => void layers.splice(layers.indexOf(layer), 1);
  }, [state, root, close]);
}

interface Placing {
  side: Side | undefined;
  clear: PopoverProps["clear"];
  beside: string | undefined;
}

/** 放在一整块的旁边。before 是已经选好的一边，没有就重新选（聚焦-15）。返回用的是哪一边。 */
function putBeside(block: Element, el: HTMLElement, before: Edge | null) {
  const view = { width: document.body.clientWidth, height: window.innerHeight };
  const from = block.getBoundingClientRect();
  if (!before) el.style.removeProperty("--at-most");
  const edge = before ?? edgeFor(from, { width: el.offsetWidth, height: el.offsetHeight }, view);
  el.style.setProperty("--at-most", `${mostAt(edge, from, view)}px`);
  return { edge, ...placeAt(edge, from, { width: el.offsetWidth, height: el.offsetHeight }, view) };
}

function usePosition(open: boolean, { side, clear, beside }: Placing, root: RefObject<HTMLElement | null>, panel: RefObject<HTMLElement | null>) {
  const spotFor = useEffectEvent((anchor: Element, size: { width: number; height: number }) => {
    const view = { width: document.body.clientWidth, height: window.innerHeight };
    const from = anchor.getBoundingClientRect();
    return clear ? placeClear(from, size, view, clear().map((el) => el.getBoundingClientRect())) : place(from, size, view, side);
  });
  const whole = clear !== undefined;
  useLayoutEffect(() => {
    const el = panel.current;
    const anchor = whole ? root.current : root.current?.querySelector("button");
    if (!open || !el || !anchor) return;
    const block = beside ? anchor.closest(beside) : null;
    let edge: Edge | null = null;
    const follow = () => {
      const spot = block ? putBeside(block, el, edge) : { edge: null, ...spotFor(anchor, { width: el.offsetWidth, height: el.offsetHeight }) };
      const { left, top } = spot;
      edge = spot.edge;
      el.style.setProperty("--at-left", `${left}px`);
      el.style.setProperty("--at-top", `${top}px`);
    };
    const update = () => {
      edge = null;
      follow();
    };
    // 浮层里面自己滚动时，位置不用变。
    const scrolled = (event: Event) => {
      if (!el.contains(event.target as Node)) update();
    };
    el.showPopover();
    update();
    const resized = new ResizeObserver(follow);
    resized.observe(el);
    window.addEventListener("resize", update);
    window.addEventListener("scroll", scrolled, true);
    return () => {
      resized.disconnect();
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", scrolled, true);
    };
  }, [open, side, whole, beside, root, panel]);
}

/** 打开后光标放在哪里：写明的那一项、输入框、已选中的一项、第一个按钮。 */
const FIRST = ["[data-start]", "input, textarea", '[aria-checked="true"]', "button"];

function focusInside(panel: HTMLElement): void {
  const target = FIRST.map((selector) => panel.querySelector<HTMLElement>(selector)).find((el) => el !== null);
  (target ?? panel).focus({ preventScroll: true });
}

/** 收起、鼠标停着时先看看、固定住 */
export type Openness = "closed" | "peek" | "pinned";
export const PEEK_MS = 180;
/** 鼠标从按钮移到浮层要一点时间，等一下再收起 */
const LEAVE_MS = 400;

/** 鼠标停留时先显示。已经有固定住的浮层时不打扰。 */
function usePeek(setState: (next: (now: Openness) => Openness) => void, near: boolean | undefined, pinned: boolean) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** 鼠标在浮层上 */
  const inside = useRef(false);
  useEffect(() => () => clearTimeout(timer.current), []);
  const later = (from: Openness, to: Openness, ms: number) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (to === "closed" || layers.every((layer) => layer.peeking)) setState((now) => (now === from ? to : now));
    }, ms);
  };
  const follow = useEffectEvent((on: boolean) => {
    if (on) {
      inside.current = false;
      later("closed", "peek", PEEK_MS);
    }
    // “离开画布上的任务”可能比“到了浮层上”晚一步才知道，这时不收起。
    else if (!inside.current) later("peek", "closed", LEAVE_MS);
  });
  useEffect(() => {
    if (near !== undefined) follow(near);
  }, [near]);
  // 已经固定住，之前等着的显示或收起都不算了，免得刚关掉又弹出来。移过去和点击可能同时到，所以放在上面那步后面。
  useEffect(() => {
    if (pinned) clearTimeout(timer.current);
  }, [pinned]);
  return {
    onPointerEnter: (event: PointerOver) => {
      if (event.pointerType !== "mouse") return;
      inside.current = true;
      later("closed", "peek", PEEK_MS);
    },
    onPointerLeave: () => {
      inside.current = false;
      later("peek", "closed", LEAVE_MS);
    },
    onPointerDown: () => clearTimeout(timer.current),
  };
}

/** 全站唯一的浮层。位置、只开一个、Esc、点外面关闭、关闭后回到原处都在这里。 */
export function Popover({ trigger, title, head, side, clear, beside, wide = false, hover = false, near, unsaved = false, onState, onClosed, children }: PopoverProps) {
  const [state, setState] = useState<Openness>("closed");
  const open = state !== "closed";
  const pinned = state === "pinned";
  const root = useRef<HTMLSpanElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [dismiss] = useState(() => () => setState("closed"));
  const id = useId();
  usePosition(open, { side, clear, beside }, root, panel);
  useOnlyOne(state, root, dismiss);
  useUnsaved(unsaved, root);
  const peek = usePeek(setState, near, pinned);
  const tell = useEffectEvent(() => onState?.(state));
  useEffect(() => void tell(), [state]);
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
      if (!near && !root.current?.contains(event.target as Node)) dismiss();
    };
    document.addEventListener("pointerdown", onOutside);
    return () => document.removeEventListener("pointerdown", onOutside);
  }, [open, near, dismiss]);

  // 换成另一个列表时标题会变，光标也要重新放好。
  useEffect(() => {
    if (pinned && panel.current) focusInside(panel.current);
  }, [pinned, title]);

  return (
    <span ref={root} className={styles.root} data-wide={wide || undefined} {...(hover && peek)}>
      {trigger({ onClick: () => (!pinned ? setState("pinned") : unsaved || close()), "aria-expanded": open, "aria-controls": id })}
      {open && (
        <div ref={panel} id={id} popover="manual" role="dialog" aria-label={title} tabIndex={-1} className={styles.panel} data-plain={clear !== undefined || undefined} onPointerDown={() => setState("pinned")}>
          {!clear && <div className={styles.head}>{head ?? title}</div>}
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
