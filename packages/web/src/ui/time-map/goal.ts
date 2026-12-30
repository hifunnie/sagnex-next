import type { PastStatus } from "@sagnex/domain";
import type { TimeLayout } from "./layout";
import type { LinkLine } from "./link-lines";
import type { MapMark, MotionGoal } from "./motion";
import { namedTasks } from "./names";

/** 页面告诉画布：现在应该是什么样。 */
export interface StageView {
  layout: TimeLayout;
  titles: ReadonlyMap<string, string>;
  status: ReadonlyMap<string, PastStatus>;
  hints: ReadonlyMap<string, string>;
  /** 全部软关联的线，以及当时已经有的是哪些 */
  lines: readonly LinkLine[];
  linked: ReadonlySet<string>;
  /** 只看哪张卡片。null 是全部 */
  chosen: string | null;
  /** 和它有关联的卡片 */
  near: ReadonlySet<string>;
  /** 字幕正说到哪个任务 */
  mark: MapMark | null;
  /** 显示那时还没有的任务 */
  future: boolean;
  speed: number;
  /** 拖动时间或从头播放时加一，画面直接变过去 */
  jumps: number;
}

const NEAR = 0.45;
const FAR = 0.12;
const FUTURE = 0.38;

/** 只看一张卡片时，别的卡片有多清楚 */
export const clearIn = ({ chosen, near }: StageView, cardId: string) => {
  if (chosen === null || chosen === cardId) return 1;
  return near.has(cardId) ? NEAR : FAR;
};

export function goalOf(view: StageView, zoom: number): MotionGoal {
  const { layout, status, mark, future, speed } = view;
  const shownOf = (id: string, now: PastStatus) => (now ? 1 : future ? FUTURE : 0) * clearIn(view, layout.nodes.get(id)?.cardId ?? "");
  return { status, shownOf, named: namedTasks(layout.nodes, status, mark?.id ?? null, zoom), wires: layout.wires, mark, speed };
}

/** 卡片有多亮：有正在做的最亮，只有暂停的亮一半。 */
export function lightOf(ids: readonly string[], status: StageView["status"]): number {
  if (ids.some((id) => status.get(id) === "in_progress")) return 1;
  return ids.some((id) => status.get(id) === "paused") ? 0.45 : 0;
}
