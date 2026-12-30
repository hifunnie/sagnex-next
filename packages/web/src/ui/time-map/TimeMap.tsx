import { createContext, type CSSProperties, memo, type PointerEvent, type ReactNode, use, useCallback, useEffect, useEffectEvent, useImperativeHandle, useMemo, useRef, type Ref, useState } from "react";
import type { Point } from "../pack";
import { closePopovers, isPinned, type Openness, PEEK_MS, Popover } from "../Popover";
import { useGradual } from "../use-gradual";
import { useSize } from "../use-size";
import { layoutTime, type MapCard } from "./layout";
import { routeLinks } from "./link-lines";
import type { Focus } from "./pick";
import { Pinch } from "./pinch";
import type { MapLink } from "./picture";
import { Stage } from "./stage";
import type { StageView } from "./goal";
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
}

/** 点开的小卡片，打开时才算。 */
export interface TaskLook {
  head: (id: string) => ReactNode;
  content: (id: string) => ReactNode;
}

export interface TimeMapProps extends Omit<StageView, "layout" | "titles" | "lines"> {
  cards: readonly MapCard[];
  tasks: readonly MapTask[];
  links: readonly MapLink[];
  look: TaskLook;
  /** 一个任务的小卡片：先看看、固定住，或收起了 */
  onLook: (id: string, state: Openness) => void;
  /** 点了哪张卡片的空白处。null 是点在卡片外面 */
  onPickCard: (id: string | null) => void;
  handle?: Ref<TimeMapHandle>;
}

/** 移动得比这还少，算是点了一下 */
const DRAG_FROM = 4;
const WHEEL_SPEED = 0.0013;
/** 窗口形状变得不多时，位置不变 */
const ASPECT_STEP = 0.25;

interface StageRef {
  readonly current: Stage | null;
}

/** 过去-13：停一会儿才有反应，路过不算。指着线时，label 是哪一条和鼠标在哪里。 */
function useLinger(stage: StageRef) {
  const [label, setLabel] = useState<(Point & { id: string }) | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const last = useRef<{ key: string; at: Point }>({ key: "", at: { x: 0, y: 0 } });
  useEffect(() => () => clearTimeout(timer.current), []);
  const linger = (focus: Focus | null, at: Point = last.current.at) => {
    const key = focus ? `${focus.type} ${focus.id}` : "";
    const same = key === last.current.key;
    last.current = { key, at };
    if (same) return;
    clearTimeout(timer.current);
    setLabel(null);
    if (!focus) return stage.current?.look(null);
    timer.current = setTimeout(() => {
      stage.current?.look(focus);
      if (focus.type === "link") setLabel({ id: focus.id, ...last.current.at });
    }, PEEK_MS);
  };
  return { label, linger };
}

/** 上面放不下时，说明放到鼠标下面 */
const LABEL_ROOM = 150;

/** 指着的那条线的说明，出现在鼠标旁边。 */
const LinkLabel = ({ link, x, y }: Point & { link: MapLink }) => (
  <div role="tooltip" className={styles.label} data-below={y < LABEL_ROOM || undefined} style={{ "--at-left": `${x}px`, "--at-top": `${y}px` } as CSSProperties}>
    {link.text && <b>{link.text}</b>}
    <span>{link.ends[0].name}</span>
    <span>和 {link.ends[1].name}</span>
  </div>
);

interface HandsOptions {
  /** 鼠标在哪个任务上 */
  onOver: (id: string | null) => void;
  onPickCard: TimeMapProps["onPickCard"];
  linger: ReturnType<typeof useLinger>["linger"];
}

/** 在画布上按住拖动、两个手指缩放、点任务和卡片、停在任务上。 */
function useHands(stage: StageRef, { onOver, onPickCard, linger }: HandsOptions) {
  const leave = () => {
    stage.current?.hover(null);
    linger(null);
    onOver(null);
  };
  /** 鼠标移到这里，返回指着哪一种东西 */
  const point = (at: Point) => {
    const focus = stage.current?.pick(at) ?? null;
    const task = focus?.type === "task" ? focus.id : null;
    stage.current?.hover(task);
    linger(focus, at);
    onOver(task);
    return focus?.type ?? "";
  };
  const press = (focus: Focus | null, closing: boolean) => {
    if (focus?.type === "task") document.getElementById(buttonId(focus.id))?.click();
    // 有固定住的小卡片或列表时，这一下只是收起它。
    else if (focus?.type !== "link" && !closing) onPickCard(focus?.id ?? null);
  };
  const [pinch] = useState(() => new Pinch());
  const start = useRef<(Point & { moved: boolean; closing: boolean }) | null>(null);
  const spot = ({ currentTarget, clientX, clientY }: PointerEvent<HTMLElement>): Point => {
    const box = currentTarget.getBoundingClientRect();
    return { x: clientX - box.left, y: clientY - box.top };
  };
  return {
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      if (event.button !== 0) return;
      pinch.down(event.pointerId, spot(event));
      // 第二个手指按下以后，就不再是拖动或点一下了。
      start.current = pinch.active ? null : { ...spot(event), moved: false, closing: isPinned() };
      if (pinch.active) closePopovers();
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      const at = spot(event);
      const two = pinch.move(event.pointerId, at);
      if (two) {
        stage.current?.drag(two.by.x, two.by.y);
        stage.current?.zoom(two.at, two.times);
        return;
      }
      const from = start.current;
      if (!from) {
        event.currentTarget.dataset["over"] = point(at);
        return;
      }
      if (!from.moved && Math.hypot(at.x - from.x, at.y - from.y) < DRAG_FROM) return;
      if (!from.moved) {
        leave();
        closePopovers();
      }
      stage.current?.drag(at.x - from.x, at.y - from.y);
      start.current = { ...from, ...at, moved: true };
      event.currentTarget.toggleAttribute("data-dragging", true);
    },
    onPointerUp: (event: PointerEvent<HTMLElement>) => {
      pinch.up(event.pointerId);
      const from = start.current;
      start.current = null;
      event.currentTarget.toggleAttribute("data-dragging", false);
      if (!from || from.moved) return;
      press(stage.current?.pick(from) ?? null, from.closing);
    },
    onPointerCancel: ({ pointerId }: PointerEvent<HTMLElement>) => {
      pinch.up(pointerId);
      start.current = null;
    },
    onPointerLeave: leave,
  };
}

/** 一批建几个任务按钮 */
const SPOT_BATCH = 30;

const Look = createContext<TaskLook | null>(null);
/** 只在小卡片打开时才画，所以内容变了，只有打开的那个跟着变。 */
const Inside = ({ id, part }: { id: string; part: keyof TaskLook }) => use(Look)?.[part](id);

interface SpotProps extends MapTask, Point {
  near: boolean;
  onLook: TimeMapProps["onLook"];
  onReveal: (id: string) => void;
}

/** 一个任务看不见的按钮和它的小卡片。任务很多，没变的不重画。 */
const Spot = memo(function Spot({ id, title, about, x, y, near, onLook, onReveal }: SpotProps) {
  return (
    <span className={styles.spot} style={{ left: x, top: y }}>
      <Popover
        title={title}
        head={<Inside id={id} part="head" />}
        side="center"
        hover
        near={near}
        onState={(state) => onLook(id, state)}
        trigger={(props) => (
          <button
            {...props}
            type="button"
            id={buttonId(id)}
            className={styles.target}
            aria-label={`${title}，${about}`}
            onFocus={(event) => event.currentTarget.matches(":focus-visible") && onReveal(id)}
          />
        )}
      >
        {() => <Inside id={id} part="content" />}
      </Popover>
    </span>
  );
});

const buttonId = (taskId: string) => `past-${taskId}`;

/** 过去-1 到 过去-3、过去-9：位置固定的进展图。画面在画布上，每个任务另外有一个看不见的按钮，用键盘和读屏软件也能点开。 */
export function TimeMap({ cards, tasks, links, look, onLook, onPickCard, handle, ...view }: TimeMapProps) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage | null>(null);
  const size = useSize(root, true);
  const aspect = size && Math.max(ASPECT_STEP, Math.round(size.width / size.height / ASPECT_STEP) * ASPECT_STEP);
  const layout = useMemo(() => (aspect ? layoutTime(cards, aspect) : null), [cards, aspect]);
  const titles = useMemo(() => new Map(tasks.map((task) => [task.id, task.title])), [tasks]);
  const lines = useMemo(() => (layout ? routeLinks(layout, links) : []), [layout, links]);
  const [over, setOver] = useState<string | null>(null);
  const { label, linger } = useLinger(stage);
  const hands = useHands(stage, { onOver: setOver, onPickCard, linger });
  const pointed = label && view.linked.has(label.id) && links.find((link) => link.id === label.id);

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

  const count = useGradual(tasks.length, SPOT_BATCH);
  const reveal = useCallback((id: string) => stage.current?.reveal(id), []);
  const endLinger = useEffectEvent(() => linger(null));
  useEffect(() => {
    const el = root.current;
    // 要拦住页面自己的滚动，只能这样登记。
    const onWheel = (event: WheelEvent) => {
      // 小卡片里面自己滚动。
      if (event.target !== canvas.current) return;
      event.preventDefault();
      setOver(null);
      endLinger();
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
      {pointed && <LinkLabel link={pointed} x={label.x} y={label.y} />}
      <div ref={layer} className={styles.layer} role="group" aria-label="当时的任务">
        <Look value={look}>
          {tasks.slice(0, count).map((task) => {
            const at = layout?.nodes.get(task.id);
            return at && <Spot key={task.id} {...task} x={at.x} y={at.y} near={over === task.id} onLook={onLook} onReveal={reveal} />;
          })}
        </Look>
      </div>
    </div>
  );
}
