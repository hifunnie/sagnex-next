import { type CSSProperties, type ReactNode, useEffect, useMemo, useRef } from "react";
import { isCalm } from "@/design";
import { aboutSpots, belongPath, type Box, CORNER, type FlowLink, layoutFlow, pathOf } from "./flow-layout";
import styles from "./FlowMap.module.css";
import { LinkNote } from "./LinkNote";

const TASK = { width: 228, height: 76 };
/** 有说明的多一行 */
const TALL = { width: 228, height: 94 };
const FOLD = { width: 58, height: 30 };
const GAPS = { x: 52, y: 18 };
/** 任务流的节点有多高。上下各留够一半，它才能和任何一个任务对齐 */
const ROOT = 76;
/** 竖线到第一列任务有多远 */
const GUTTER = 28;
/** 竖线画在哪里。线宽 2，往里 1，左边才不会被滚动区域切掉 */
const TRUNK = 1 - GUTTER;
/** 右边多留一点，“+”才不会被截掉。 */
const ROOM = 16;
/** 上面留的空，和样式里的一样。节点在上面一行时，竖线从这里开始 */
const TOP = 18;

export interface FlowNode {
  id: string;
  /** 收起来的“✓ 数字” */
  folded?: boolean;
  /** 任务有说明 */
  tall?: boolean;
  content: ReactNode;
}

export interface FlowMapProps {
  /** 最左边任务流自己的节点，和它的编号（详情-17） */
  root: { id: string; content: ReactNode };
  nodes: readonly FlowNode[];
  links: readonly FlowLink[];
  selectedId: string | null;
  /** 第几次从别处跳到选中的任务，0 表示不是（抽屉-13） */
  jump?: number;
}

const middle = (box: Box | undefined) => (box ? box.top + box.height / 2 : 0);

/** 一条任务流：左边是它的节点，右边是先后图。比屏幕宽时只有先后图左右滚动，节点不动（详情-5、详情-21）。 */
export function FlowMap({ root, nodes, links, selectedId, jump = 0 }: FlowMapProps) {
  const scroll = useRef<HTMLDivElement>(null);
  const settled = useRef(false);
  const layout = useMemo(() => layoutFlow(nodes.map(({ id, folded, tall }) => ({ id, ...(folded ? FOLD : tall ? TALL : TASK) })), links, GAPS), [nodes, links]);
  const folds = new Set(nodes.filter((node) => node.folded).map((node) => node.id));
  const { left, top } = (selectedId !== null && layout.boxes.get(selectedId)) || {};

  // 抽屉-1：选中的，或者选中后位置变了，都滚动到看得见的地方；从别处跳过来的放到中间（抽屉-13）。
  useEffect(() => {
    if (left === undefined || top === undefined) return;
    const smooth = settled.current && !isCalm();
    const selected = scroll.current?.querySelector("[data-selected-node]");
    selected?.scrollIntoView({ block: jump > 0 ? "center" : "nearest", inline: "nearest", behavior: smooth ? "smooth" : "auto" });
  }, [selectedId, left, top, jump]);

  // 放在滚动的后面：刚打开这一页时直接到位，不用看着它滚过去。
  useEffect(() => {
    settled.current = true;
    return () => void (settled.current = false);
  }, []);

  const first = middle(layout.starts[0]);
  const last = middle(layout.starts.at(-1));
  const above = Math.max(0, ROOT / 2 - first);
  const below = Math.max(0, ROOT / 2 - (layout.height - last));
  // 节点只在第一个和最后一个任务之间移动，并让开两端的圆角，才接得上竖线。
  const inset = layout.starts.length > 1 ? CORNER : 0;
  const places = { "--at-above": `${first + above - ROOT / 2 + inset}px`, "--at-below": `${layout.height - last + below - ROOT / 2 + inset}px` };
  return (
    <div className={styles.flow} style={places as CSSProperties}>
      <div className={styles.side}>
        <div className={styles.root} data-flow-node={root.id}>
          {root.content}
        </div>
      </div>
      <div ref={scroll} className={styles.scroll} data-flow-scroll>
        <div className={styles.map} style={{ width: layout.width + ROOM, height: layout.height, marginLeft: GUTTER, marginTop: above, marginBottom: below }}>
          <svg width={layout.width} height={layout.height} aria-hidden="true">
            <g data-belong="side">
              <path d={belongPath(layout.starts, TRUNK)} />
            </g>
            <g data-belong="above">
              <path d={belongPath(layout.starts, TRUNK, -above - TOP)} />
            </g>
            {layout.routes.map(({ link: { from, to }, boxes }) => {
              const end = boxes.at(-1);
              return (
                <g key={`${from} ${to}`} data-folded={folds.has(from) || folds.has(to) || undefined}>
                  <path d={pathOf(boxes)} />
                  {end && <circle cx={end.left} cy={end.top + end.height / 2} r="3" />}
                </g>
              );
            })}
          </svg>
          {aboutSpots(layout.routes).map(({ link, about, spot }) => (
            <LinkNote key={`${link.from} ${link.to}`} text={about} left={spot.x} top={spot.y} />
          ))}
          {nodes.map(({ id, content }) => {
            const box = layout.boxes.get(id);
            return (
              <div key={id} className={styles.node} data-flow-node={id} data-selected-node={id === selectedId || undefined} style={{ left: box?.left, top: box?.top }}>
                {content}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
