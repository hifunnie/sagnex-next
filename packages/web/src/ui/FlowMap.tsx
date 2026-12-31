import { type ReactNode, useEffect, useMemo, useRef } from "react";
import { type FlowLink, layoutFlow, pathOf } from "./flow-layout";
import styles from "./FlowMap.module.css";

const TASK = { width: 228, height: 76 };
/** 有说明的多一行 */
const TALL = { width: 228, height: 94 };
const FOLD = { width: 58, height: 30 };
const GAPS = { x: 52, y: 18 };
/** 右边多留一点，“+”才不会被截掉。 */
const ROOM = 16;

export interface FlowNode {
  id: string;
  /** 收起来的“✓ 数字” */
  folded?: boolean;
  /** 任务有说明 */
  tall?: boolean;
  content: ReactNode;
}

export interface FlowMapProps {
  nodes: readonly FlowNode[];
  links: readonly FlowLink[];
  selectedId: string | null;
}

/** 一条任务流的先后图。比屏幕宽时只在自己这一段里左右滚动（详情-5）。 */
export function FlowMap({ nodes, links, selectedId }: FlowMapProps) {
  const root = useRef<HTMLDivElement>(null);
  const layout = useMemo(() => layoutFlow(nodes.map(({ id, folded, tall }) => ({ id, ...(folded ? FOLD : tall ? TALL : TASK) })), links, GAPS), [nodes, links]);
  const folds = new Set(nodes.filter((node) => node.folded).map((node) => node.id));
  const { left, top } = (selectedId !== null && layout.boxes.get(selectedId)) || {};

  // 抽屉-1：选中的，或者选中后位置变了，都滚动到看得见的地方。
  useEffect(() => {
    if (left === undefined || top === undefined) return;
    const calm = document.documentElement.hasAttribute("data-calm");
    const selected = root.current?.querySelector("[data-selected-node]");
    selected?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: calm ? "auto" : "smooth" });
  }, [selectedId, left, top]);

  return (
    <div ref={root} className={styles.scroll} data-flow-scroll>
      <div className={styles.map} style={{ width: layout.width + ROOM, height: layout.height }}>
        <svg width={layout.width} height={layout.height} aria-hidden="true">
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
  );
}
