import { type PointerEvent, type ReactNode, useEffect, useEffectEvent, useImperativeHandle, useMemo, useRef, type Ref, useState } from "react";
import type { Point } from "../pack";
import { closePopovers, type Openness, Popover } from "../Popover";
import { useSize } from "../use-size";
import { layoutTime, type MapCard } from "./layout";
import { routeLinks } from "./link-lines";
import type { MapLink } from "./picture";
import { Stage, type StageView } from "./stage";
import styles from "./TimeMap.module.css";

export interface TimeMapHandle {
  /** 看全部，或者看选中的那张卡片 */
  fit: () => void;
  /** 让这个任务看得见，不被 panel 挡住 */
  reveal: (id: string, panel: Element | null) => void;
}

export interface MapTask {
  id: string;
  title: string;
  /** 给读屏软件：当时的状态 */
  about: string;
  /** 点开的小卡片，打开时才算 */
  head: () => ReactNode;
  content: () => ReactNode;
}

export interface TimeMapProps extends Omit<StageView, "layout" | "titles" | "lines"> {
  cards: readonly MapCard[];
  tasks: readonly MapTask[];
  links: readonly MapLink[];
  /** 一个任务的小卡片：先看看、固定住，或收起了 */
  onLook: (id: string, state: Openness) => void;
  handle?: Ref<TimeMapHandle>;
}

/** 移动得比这还少，算是点了一下 */
const DRAG_FROM = 4;
const WHEEL_SPEED = 0.0013;
/** 窗口形状变得不多时，位置不变 */
const ASPECT_STEP = 0.25;

/** 在画布上按住拖动、点任务、停在任务上。鼠标停在哪个任务上由 onOver 说出去。 */
function useHands(stage: { readonly current: Stage | null }, onOver: (id: string | null) => void) {
  const start = useRef<(Point & { moved: boolean }) | null>(null);
  const spot = ({ currentTarget, clientX, clientY }: PointerEvent<HTMLElement>): Point => {
    const box = currentTarget.getBoundingClientRect();
    return { x: clientX - box.left, y: clientY - box.top };
  };
  return {
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      if (event.button !== 0) return;
      start.current = { ...spot(event), moved: false };
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      const at = spot(event);
      const from = start.current;
      if (!from) {
        const focus = stage.current?.pick(at) ?? null;
        const task = focus?.type === "task" ? focus.id : null;
        stage.current?.hover(focus);
        onOver(task);
        event.currentTarget.toggleAttribute("data-over", task !== null);
        return;
      }
      if (!from.moved && Math.hypot(at.x - from.x, at.y - from.y) < DRAG_FROM) return;
      if (!from.moved) {
        onOver(null);
        closePopovers();
      }
      stage.current?.drag(at.x - from.x, at.y - from.y);
      start.current = { ...at, moved: true };
      event.currentTarget.toggleAttribute("data-dragging", true);
    },
    onPointerUp: (event: PointerEvent<HTMLElement>) => {
      const from = start.current;
      start.current = null;
      event.currentTarget.toggleAttribute("data-dragging", false);
      if (!from || from.moved) return;
      const focus = stage.current?.pick(from);
      if (focus?.type === "task") document.getElementById(buttonId(focus.id))?.click();
    },
    onPointerCancel: () => {
      start.current = null;
    },
    onPointerLeave: () => {
      stage.current?.hover(null);
      onOver(null);
    },
  };
}

const buttonId = (taskId: string) => `past-${taskId}`;

/** 过去-1 到 过去-3、过去-9：位置固定的进展图。画面在画布上，每个任务另外有一个看不见的按钮，用键盘和读屏软件也能点开。 */
export function TimeMap({ cards, tasks, links, onLook, handle, ...view }: TimeMapProps) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage | null>(null);
  const size = useSize(root);
  const aspect = size && Math.max(ASPECT_STEP, Math.round(size.width / size.height / ASPECT_STEP) * ASPECT_STEP);
  const layout = useMemo(() => (aspect ? layoutTime(cards, aspect) : null), [cards, aspect]);
  const titles = useMemo(() => new Map(tasks.map((task) => [task.id, task.title])), [tasks]);
  const lines = useMemo(() => (layout ? routeLinks(layout, links) : []), [layout, links]);
  const [over, setOver] = useState<string | null>(null);
  const hands = useHands(stage, setOver);

  useEffect(() => {
    if (!canvas.current || !layer.current) return;
    const mine = new Stage(canvas.current, layer.current);
    stage.current = mine;
    return () => mine.stop();
  }, []);
  useEffect(() => {
    if (size) stage.current?.resize(size);
  }, [size]);
  const show = useEffectEvent(() => layout && stage.current?.show({ ...view, layout, titles, lines }));
  // 每次有变化都告诉画布；画布自己比较，没变的不会重算。
  useEffect(() => void show());
  useImperativeHandle(handle, () => ({ fit: () => stage.current?.fit(), reveal: (id, panel) => stage.current?.reveal(id, panel) }), []);

  useEffect(() => {
    const el = root.current;
    // 要拦住页面自己的滚动，只能这样登记。
    const onWheel = (event: WheelEvent) => {
      // 小卡片里面自己滚动。
      if (event.target !== canvas.current) return;
      event.preventDefault();
      setOver(null);
      closePopovers();
      const box = canvas.current?.getBoundingClientRect();
      if (box) stage.current?.zoom({ x: event.clientX - box.left, y: event.clientY - box.top }, Math.exp(-event.deltaY * WHEEL_SPEED));
    };
    el?.addEventListener("wheel", onWheel, { passive: false });
    return () => el?.removeEventListener("wheel", onWheel);
  }, []);

  return (
    <div ref={root} className={styles.map}>
      <canvas ref={canvas} className={styles.canvas} aria-hidden="true" {...hands} />
      <div ref={layer} className={styles.layer} role="group" aria-label="当时的任务">
        {tasks.map(({ id, title, about, head, content }) => {
          const at = layout?.nodes.get(id);
          return (
            at && (
              <span key={id} className={styles.spot} style={{ left: at.x, top: at.y }}>
                <Popover
                  title={title}
                  head={head()}
                  side="center"
                  hover
                  near={over === id}
                  onState={(state) => onLook(id, state)}
                  trigger={(props) => (
                    <button
                      {...props}
                      type="button"
                      id={buttonId(id)}
                      className={styles.target}
                      aria-label={`${title}，${about}`}
                      onFocus={(event) => event.currentTarget.matches(":focus-visible") && stage.current?.reveal(id)}
                    />
                  )}
                >
                  {content}
                </Popover>
              </span>
            )
          );
        })}
      </div>
    </div>
  );
}
