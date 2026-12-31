import { type DragEvent, type MouseEvent, type PointerEvent, useRef } from "react";
import type { Point } from "./pack";
import { closePopovers } from "./Popover";

/** 移动得比这还少，算是点了一下 */
const DRAG_FROM = 4;

export interface DragActions<T> {
  /** 按下时记住要用到的东西。返回 null 表示这里不能拖 */
  begin: (event: PointerEvent<HTMLElement>) => T | null;
  /** at：鼠标在窗口里的位置；by：从按下算起移了多少 */
  move: (from: T, at: Point, by: Point) => void;
  /** 松手 */
  drop?: (from: T, at: Point) => void;
  /** 拖到一半被打断，例如切到了别的窗口 */
  cancel?: () => void;
}

interface Held<T> {
  from: T;
  pointer: Point;
  moved: boolean;
  /** 已经取消，等松手 */
  over: boolean;
}

const pointOf = ({ clientX, clientY }: PointerEvent): Point => ({ x: clientX, y: clientY });

/** 按住拖动。拖完松手时不算点击。stop：不拖了，不用等松手。 */
export function useDrag<T>({ begin, move, drop, cancel }: DragActions<T>) {
  const held = useRef<Held<T> | null>(null);
  // 拖完松手时会跟着一次点击，等它过去再清掉。
  const release = () => void (held.current?.moved ? setTimeout(() => (held.current = null)) : (held.current = null));
  const stop = () => {
    if (!held.current?.moved || held.current.over) return;
    held.current.over = true;
    cancel?.();
  };
  const interrupt = () => {
    stop();
    release();
  };
  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    const now = held.current;
    if (!now || now.over) return;
    // 在窗口外面松了手，回来时已经没按着了。
    if (event.buttons === 0) return interrupt();
    const at = pointOf(event);
    const by = { x: at.x - now.pointer.x, y: at.y - now.pointer.y };
    if (!now.moved && Math.hypot(by.x, by.y) < DRAG_FROM) return;
    if (!now.moved) {
      event.currentTarget.setPointerCapture(event.pointerId);
      closePopovers();
      now.moved = true;
    }
    move(now.from, at, by);
  };
  const handlers = {
    onDragStart: (event: DragEvent) => event.preventDefault(),
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      const from = event.button === 0 ? begin(event) : null;
      if (from !== null) held.current = { from, pointer: pointOf(event), moved: false, over: false };
    },
    onPointerMove,
    onPointerUp: (event: PointerEvent<HTMLElement>) => {
      const now = held.current;
      release();
      if (now?.moved && !now.over) drop?.(now.from, pointOf(event));
    },
    onPointerCancel: interrupt,
    onClickCapture: (event: MouseEvent) => {
      if (held.current?.moved) event.stopPropagation();
    },
  };
  return { handlers, stop };
}
