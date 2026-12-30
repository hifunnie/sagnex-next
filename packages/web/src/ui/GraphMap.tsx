import { type DragEvent, type MouseEvent, type PointerEvent, type ReactNode, useMemo, useRef, useState } from "react";
import { Button } from "./Button";
import { layoutGraph } from "./graph-layout";
import { arrange, settle } from "./graph-settle";
import styles from "./GraphMap.module.css";
import { type ListGroup, ListPopover } from "./List";
import type { Point, Size } from "./pack";
import { closePopovers, Popover } from "./Popover";
import { useSize } from "./use-size";

const CARD = { width: 200, height: 74 };
const GAP = { width: 56, height: 52 };
/** 线弯一点点，两张卡片正对着时也看得出是一条线 */
const BEND = 0.06;
/** 移动得比这还少，算是点了一下 */
const DRAG_FROM = 4;

export interface GraphNode {
  id: string;
  title: string;
  content: ReactNode;
  /** 鼠标停留时显示的完整卡片 */
  preview: ReactNode;
}

export interface GraphEdge {
  id: string;
  a: string;
  b: string;
  count: number;
  /** 点开后的标题，例如“搬家 和 读书” */
  title: string;
  groups: readonly ListGroup[];
}

export interface GraphMapProps {
  nodes: readonly GraphNode[];
  edges: readonly GraphEdge[];
  /** 拖过的卡片放在哪里 */
  moved: ReadonlyMap<string, Point>;
  onMove: (id: string, to: Point) => void;
  onReset: () => void;
}

/** 关系图-2：1 个、2–3 个、4 个以上。 */
const weightOf = (count: number) => (count > 3 ? 3 : count > 1 ? 2 : 1);
const WEIGHTS = ["1 个关联", "2–3 个", "4 个以上"];

function pathBetween(a: Point, b: Point): { d: string; middle: Point } {
  const [from, to] = [a, b].map(({ x, y }) => ({ x: x + CARD.width / 2, y: y + CARD.height / 2 })) as [Point, Point];
  const bend = { x: (from.x + to.x) / 2 + (to.y - from.y) * BEND, y: (from.y + to.y) / 2 - (to.x - from.x) * BEND };
  const middle = { x: (from.x + to.x) / 4 + bend.x / 2, y: (from.y + to.y) / 4 + bend.y / 2 };
  return { d: `M${from.x} ${from.y}Q${bend.x} ${bend.y} ${to.x} ${to.y}`, middle };
}

interface EdgeProps {
  edge: GraphEdge;
  from: Point;
  to: Point;
  look: "on" | "dim" | undefined;
  onFocus: (id: string | null) => void;
}

/** 一条线。点线上任何地方都打开列表，用键盘时停在线的中间（关系图-4）。 */
function Edge({ edge, from, to, look, onFocus }: EdgeProps) {
  const { d, middle } = pathBetween(from, to);
  return (
    <ListPopover
      title={edge.title}
      side="center"
      groups={edge.groups}
      trigger={(props) => (
        <>
          <svg className={styles.edge} data-weight={weightOf(edge.count)} data-look={look} aria-hidden="true">
            <path d={d} />
            <path className={styles.reach} d={d} onClick={props.onClick} onPointerEnter={() => onFocus(edge.id)} onPointerLeave={() => onFocus(null)} />
          </svg>
          <button
            {...props}
            type="button"
            className={styles.middle}
            data-look={look}
            style={{ left: middle.x, top: middle.y }}
            aria-label={`${edge.title}，${edge.count} 个关联`}
            onPointerEnter={() => onFocus(edge.id)}
            onPointerLeave={() => onFocus(null)}
            onFocus={() => onFocus(edge.id)}
            onBlur={() => onFocus(null)}
          />
        </>
      )}
    />
  );
}

interface NodeProps {
  node: GraphNode;
  at: Point;
  look: EdgeProps["look"];
  onFocus: (id: string | null) => void;
  onDrag: (to: Point) => void;
}

/** 按住拖动。拖完松手时不算点击。 */
function useDrag(at: Point, onDrag: NodeProps["onDrag"]) {
  const start = useRef<{ pointer: Point; at: Point; moved: boolean } | null>(null);
  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    const from = start.current;
    if (!from) return;
    const by = { x: event.clientX - from.pointer.x, y: event.clientY - from.pointer.y };
    if (!from.moved && Math.hypot(by.x, by.y) < DRAG_FROM) return;
    if (!from.moved) {
      event.currentTarget.setPointerCapture(event.pointerId);
      closePopovers();
    }
    from.moved = true;
    onDrag({ x: from.at.x + by.x, y: from.at.y + by.y });
  };
  return {
    onDragStart: (event: DragEvent) => event.preventDefault(),
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      if (event.button === 0) start.current = { pointer: { x: event.clientX, y: event.clientY }, at, moved: false };
    },
    onPointerMove,
    onPointerUp: () => {
      // 拖完松手时会跟着一次点击，等它过去再清掉。
      if (!start.current?.moved) start.current = null;
      else setTimeout(() => (start.current = null));
    },
    onPointerCancel: () => (start.current = null),
    onClickCapture: (event: MouseEvent) => {
      if (start.current?.moved) event.stopPropagation();
    },
  };
}

/** 一张小卡片。鼠标停留时，旁边显示完整的卡片（关系图-3、件-15）。 */
function Node({ node, at, look, onFocus, onDrag }: NodeProps) {
  const root = useRef<HTMLDivElement>(null);
  const drag = useDrag(at, onDrag);
  const related = () => [...(root.current?.parentElement?.querySelectorAll('[data-look="on"]:not(svg)') ?? [])].filter((other) => other !== root.current);
  return (
    <div
      ref={root}
      className={styles.node}
      style={{ left: at.x, top: at.y }}
      data-look={look}
      data-node={node.id}
      onPointerEnter={() => onFocus(node.id)}
      onPointerLeave={() => onFocus(null)}
      onFocus={() => onFocus(node.id)}
      onBlur={() => onFocus(null)}
    >
      <Popover
        hover
        title={node.title}
        clear={related}
        trigger={() => (
          <div className={styles.grip} {...drag}>
            {node.content}
          </div>
        )}
      >
        {() => node.preview}
      </Popover>
    </div>
  );
}

/** 每张卡片放在哪里，以及整张图有多大。 */
function usePlaces(shape: string, frame: Size | null, moved: ReadonlyMap<string, Point>) {
  // 只有卡片、连线或窗口变了才重新排，改名称、改进度时位置不动。
  const layout = useMemo(() => {
    if (!frame) return new Map<string, Point>();
    const [ids, ends] = JSON.parse(shape) as [string[], { a: string; b: string }[]];
    return layoutGraph(ids, ends, { card: CARD, gap: GAP, frame });
  }, [shape, frame]);
  const { width = 0, height = 0 } = frame ?? {};
  const right = Math.max(width, ...[...layout.values()].map(({ x }) => x + CARD.width));
  const places = useMemo(() => arrange(layout, moved, CARD, right), [layout, moved, right]);
  const size = { width: right, height: Math.max(height, ...[...places.values()].map(({ y }) => y + CARD.height)) };
  return { places, size };
}

/** 卡片之间的关系图。位置自动算好，也可以拖动卡片。 */
export function GraphMap({ nodes, edges, moved, onMove, onReset }: GraphMapProps) {
  const root = useRef<HTMLDivElement>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const shape = JSON.stringify([nodes.map(({ id }) => id), edges.map(({ a, b }) => ({ a, b }))]);
  const { places, size } = usePlaces(shape, useSize(root), moved);

  const near = new Set(edges.filter(({ id, a, b }) => focus !== null && [id, a, b].includes(focus)).flatMap(({ id, a, b }) => [id, a, b]));
  const dim = (id: string) => near.size > 0 && !near.has(id);
  const lookOf = (id: string) => (dim(id) ? "dim" : near.has(id) ? "on" : undefined);
  const drag = (id: string, to: Point) => {
    const others = [...places].filter(([other]) => other !== id).map(([, at]) => at);
    onMove(id, settle({ x: to.x, y: Math.min(to.y, size.height - CARD.height) }, others, CARD, size.width));
  };
  return (
    <div className={styles.frame}>
      <div ref={root} className={styles.scroll} role="group" aria-label="关系图">
        <div className={styles.stage} style={size}>
          {edges.map((edge) => {
            const [from, to] = [places.get(edge.a), places.get(edge.b)];
            return from && to && <Edge key={edge.id} edge={edge} from={from} to={to} look={lookOf(edge.id)} onFocus={setFocus} />;
          })}
          {nodes.map((node) => {
            const at = places.get(node.id);
            return at && <Node key={node.id} node={node} at={at} look={lookOf(node.id)} onFocus={setFocus} onDrag={(to) => drag(node.id, to)} />;
          })}
        </div>
      </div>
      <footer className={styles.legend}>
        {WEIGHTS.map((text, index) => (
          <span key={text}>
            <i data-weight={index + 1} />
            {text}
          </span>
        ))}
        <Button small icon="arrange" onClick={onReset}>
          重新排布
        </Button>
      </footer>
    </div>
  );
}
