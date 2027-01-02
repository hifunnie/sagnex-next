import { type ReactNode, useMemo, useRef, useState } from "react";
import { layoutGraph } from "./graph-layout";
import { graphLine } from "./graph-line";
import { arrange, settle } from "./graph-settle";
import styles from "./GraphMap.module.css";
import { type ListGroup, ListPopover } from "./List";
import type { Point } from "./pack";
import { Popover } from "./Popover";
import { useDrag } from "./use-drag";
import { useSize } from "./use-size";

const CARD = { width: 200, height: 74 };
const GAP = { width: 44, height: 42 };
/** 排的时候按这么高的一块地方来想，图就会往宽里排 */
const ROOM = 420;
/** 最下面的卡片到图的底边 */
const FOOT = 24;

export interface GraphNode {
  id: string;
  title: string;
  content: ReactNode;
  /** 鼠标停留时显示的完整卡片 */
  preview: ReactNode;
  /** 不符合筛选，只因为有关联才画（关系图-6） */
  quiet?: boolean;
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
}

interface EdgeProps {
  edge: GraphEdge;
  from: Point;
  to: Point;
  look: "on" | "dim" | "quiet" | undefined;
  onFocus: (id: string | null) => void;
}

/** 一条线。点线上任何地方都打开列表，用键盘时停在线的中间（关系图-4）。 */
function Edge({ edge, from, to, look, onFocus }: EdgeProps) {
  const { d, ends, middle } = graphLine(from, to, CARD);
  return (
    <ListPopover
      title={edge.title}
      side="center"
      groups={edge.groups}
      trigger={(props) => (
        <>
          <svg className={styles.edge} data-edge={edge.id} data-look={look} aria-hidden="true">
            <path d={d} />
            <path className={styles.reach} d={d} onClick={props.onClick} onPointerEnter={() => onFocus(edge.id)} onPointerLeave={() => onFocus(null)} />
          </svg>
          {ends.map(({ x, y }, index) => (
            <i key={index} className={styles.end} data-look={look} style={{ left: x, top: y }} />
          ))}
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
          >
            {edge.count > 1 && <span>{edge.count}</span>}
          </button>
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

/** 一张小卡片。鼠标停留时，旁边显示完整的卡片（关系图-3、件-15）。 */
function Node({ node, at, look, onFocus, onDrag }: NodeProps) {
  const root = useRef<HTMLDivElement>(null);
  const { handlers } = useDrag({ begin: () => at, move: (from, _, by) => onDrag({ x: from.x + by.x, y: from.y + by.y }) });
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
          <div className={styles.grip} {...handlers}>
            {node.content}
          </div>
        )}
      >
        {() => node.preview}
      </Popover>
    </div>
  );
}

/** 每张卡片放在哪里，以及整张图有多大。图有多高由卡片决定，可用的只看宽度。 */
function usePlaces(shape: string, width: number, moved: ReadonlyMap<string, Point>) {
  // 只有卡片、连线或窗口变了才重新排，改名称、改进度时位置不动。
  const layout = useMemo(() => {
    if (width === 0) return new Map<string, Point>();
    const [ids, ends] = JSON.parse(shape) as [string[], { a: string; b: string }[]];
    return layoutGraph(ids, ends, { card: CARD, gap: GAP, frame: { width, height: ROOM } });
  }, [shape, width]);
  const right = Math.max(width, ...[...layout.values()].map(({ x }) => x + CARD.width));
  const places = useMemo(() => arrange(layout, moved, CARD, right), [layout, moved, right]);
  const size = { width: right, height: Math.max(0, ...[...places.values()].map(({ y }) => y + CARD.height)) + FOOT };
  return { places, size };
}

/** 卡片之间的关系图。位置自动算好，也可以拖动卡片。 */
export function GraphMap({ nodes, edges, moved, onMove }: GraphMapProps) {
  const root = useRef<HTMLDivElement>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const shape = JSON.stringify([nodes.map(({ id }) => id), edges.map(({ a, b }) => ({ a, b }))]);
  const { places, size } = usePlaces(shape, useSize(root)?.width ?? 0, moved);

  const near = new Set(edges.filter(({ id, a, b }) => focus !== null && [id, a, b].includes(focus)).flatMap(({ id, a, b }) => [id, a, b]));
  const dim = (id: string) => near.size > 0 && !near.has(id);
  const quiet = new Set(nodes.filter((node) => node.quiet).map(({ id }) => id));
  const lookOf = (id: string, ends = [id]) => (dim(id) ? "dim" : near.has(id) ? "on" : ends.some((end) => quiet.has(end)) ? "quiet" : undefined);
  const drag = (id: string, to: Point) => {
    const others = [...places].filter(([other]) => other !== id).map(([, at]) => at);
    onMove(id, settle({ x: to.x, y: Math.min(to.y, size.height) }, others, CARD, size.width));
  };
  return (
    <div ref={root} className={styles.map} role="group" aria-label="关系图">
      <div className={styles.stage} style={size}>
        {edges.map((edge) => {
          const [from, to] = [places.get(edge.a), places.get(edge.b)];
          return from && to && <Edge key={edge.id} edge={edge} from={from} to={to} look={lookOf(edge.id, [edge.a, edge.b])} onFocus={setFocus} />;
        })}
        {nodes.map((node) => {
          const at = places.get(node.id);
          return at && <Node key={node.id} node={node} at={at} look={lookOf(node.id)} onFocus={setFocus} onDrag={(to) => drag(node.id, to)} />;
        })}
      </div>
    </div>
  );
}
