import { type PointerEvent, type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { followLink, idOf, type LinkDrag, type LinkTargets, nodeAt, targetAt } from "./link-line";
import styles from "./LinkArea.module.css";
import { type ListPage, ListPopover } from "./List";
import type { Point } from "./pack";
import { useDrag } from "./use-drag";
import { useEscape } from "./use-escape";

export interface LinkAreaProps {
  /** 从这一项拖出来，能连到哪些，各用哪种线 */
  targetsOf: (fromId: string) => LinkTargets;
  /** 在另一项上松手。还要再选一次的，返回要显示的列表 */
  onLink: (fromId: string, toId: string) => ListPage | null;
  children: ReactNode;
}

/** 从“+”按下。触屏上手指要用来滚动，不能拖（详情-15）。 */
function sourceOf({ target, pointerType }: PointerEvent): HTMLElement | null {
  const grip = pointerType === "mouse" ? (target as Element).closest("[data-link-grip]") : null;
  return nodeAt(grip);
}

/** 里面的先后图可以互相拖线连接。能不能连、连成什么由外面决定，这里只管拖动。 */
export function LinkArea({ targetsOf, onLink, children }: LinkAreaProps) {
  const root = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const live = useRef<LinkDrag | null>(null);
  const [linking, setLinking] = useState(false);
  const [menu, setMenu] = useState<{ page: ListPage; at: Point } | null>(null);

  const finish = () => {
    live.current = null;
    setLinking(false);
  };
  const { handlers, stop } = useDrag<HTMLElement>({
    begin: sourceOf,
    move: (source, at, by) => {
      if (live.current) live.current.pointer.current = at;
      else {
        live.current = { source, targets: targetsOf(idOf(source)), pointer: { current: at }, start: { x: at.x - by.x, y: at.y - by.y } };
        setLinking(true);
      }
    },
    drop: (source, at) => {
      const target = live.current && targetAt(at, live.current.targets);
      finish();
      const page = target && onLink(idOf(source), idOf(target));
      if (page) setMenu({ page, at });
    },
    cancel: finish,
  });
  useEscape(linking, stop);
  useLayoutEffect(() => {
    if (linking && live.current && root.current && svg.current) return followLink(root.current, svg.current, live.current);
  }, [linking]);

  return (
    <div ref={root} data-linking={linking || undefined} className={styles.area} {...handlers}>
      {children}
      {linking && (
        <svg ref={svg} className={styles.line} aria-hidden="true">
          <path />
          <circle r="4" />
        </svg>
      )}
      {menu && (
        <ListPopover
          {...menu.page}
          opened
          onState={(state) => state === "closed" && setMenu(null)}
          trigger={(props) => <button {...props} type="button" tabIndex={-1} className={styles.spot} style={{ left: menu.at.x, top: menu.at.y }} aria-label={menu.page.title} />}
        />
      )}
    </div>
  );
}
