import type { PastStatus } from "@sagnex/domain";
import type { MapPlot, TimeLayout } from "./layout";
import type { LinkLine } from "./link-lines";
import type { MapMark, MotionGoal } from "./motion";
import { namedTasks } from "./names";
import type { MapLink } from "./picture";

/** 页面告诉画布：现在应该是什么样。 */
export interface StageView {
  layout: TimeLayout;
  titles: ReadonlyMap<string, string>;
  status: ReadonlyMap<string, PastStatus>;
  hints: ReadonlyMap<string, string>;
  /** 当时已归档的卡片 */
  archived: ReadonlySet<string>;
  /** 全部软关联的线，以及当时已经有的是哪些 */
  lines: readonly LinkLine[];
  linked: ReadonlySet<string>;
  /** 只看哪张卡片。null 是全部 */
  chosen: string | null;
  /** 和它有关联的卡片 */
  near: ReadonlySet<string>;
  /** 字幕正说到哪个任务 */
  mark: MapMark | null;
  /** 全貌：所有任务都清楚，包括那时还没有的 */
  whole: boolean;
  speed: number;
  /** 拖动时间或从头播放时加一，画面直接变过去 */
  jumps: number;
}

const NEAR = 0.45;
const FAR = 0.12;
const FUTURE = 0.38;
/** 过去-14：不活跃的任务和卡片有多清楚 */
const QUIET_TASK = 0.35;
const QUIET_CARD = 0.6;

/** 某一刻，哪些卡片要清楚地画。 */
export interface Attention {
  /** 任务是不是活跃：正在进行、已暂停，或者字幕正说到。已归档的卡片里只有字幕正说到的算 */
  isActive: (taskId: string) => boolean;
  /** 有活跃任务的卡片 */
  active: ReadonlySet<string>;
  /** 里面的任务全部清楚：打开了全貌、只看这张，或者鼠标停在上面 */
  isFull: (cardId: string) => boolean;
  /** 已经归档，也没有要看它 */
  isResting: (cardId: string) => boolean;
}

export function attentionOf({ layout, status, archived, mark, whole, chosen }: StageView, focused: string | null): Attention {
  const isFull = (cardId: string) => whole || cardId === chosen || cardId === focused;
  const isActive = (id: string) => {
    if (id === mark?.id) return true;
    return !archived.has(layout.nodes.get(id)?.cardId ?? "") && (status.get(id) === "in_progress" || status.get(id) === "paused");
  };
  return {
    isActive,
    active: new Set(layout.plots.filter((plot) => plot.ids.some(isActive)).map((plot) => plot.id)),
    isFull,
    isResting: (cardId) => archived.has(cardId) && !isFull(cardId),
  };
}

/** 只看一张卡片时，别的卡片有多清楚 */
const clearIn = ({ chosen, near }: StageView, cardId: string) => {
  if (chosen === null || chosen === cardId) return 1;
  return near.has(cardId) ? NEAR : FAR;
};

/** 一张卡片的底和名称有多清楚 */
export const cardClear = (view: StageView, { active, isFull }: Attention, cardId: string) => clearIn(view, cardId) * (active.has(cardId) || isFull(cardId) ? 1 : QUIET_CARD);

/** 软关联平时显不显示：两边都有活跃任务，或者有一边全部清楚。 */
export const isLinkShown = ({ active, isFull }: Attention, { ends }: MapLink) => ends.every((end) => active.has(end.cardId)) || ends.some((end) => isFull(end.cardId));

export function goalOf(view: StageView, { isActive, isFull, isResting }: Attention, zoom: number): MotionGoal {
  const { layout, status, mark, whole, speed } = view;
  const shownOf = (id: string, now: PastStatus) => {
    const cardId = layout.nodes.get(id)?.cardId ?? "";
    const clear = clearIn(view, cardId);
    if (!now) return whole ? FUTURE * clear : 0;
    return isActive(id) || isFull(cardId) ? clear : QUIET_TASK * clear;
  };
  const isDoing = (id: string) => status.get(id) === "in_progress" && !isResting(layout.nodes.get(id)?.cardId ?? "");
  return { status, shownOf, named: namedTasks(layout.nodes, isDoing, mark?.id ?? null, zoom), wires: layout.wires, mark, speed, breathing: [...status.values()].includes("in_progress") };
}

/** 卡片有多亮：有正在做的最亮，只有暂停的亮一半，已归档的不亮。 */
export function lightOf({ status }: StageView, { isResting }: Attention, { id: cardId, ids }: MapPlot): number {
  if (isResting(cardId)) return 0;
  if (ids.some((id) => status.get(id) === "in_progress")) return 1;
  return ids.some((id) => status.get(id) === "paused") ? 0.45 : 0;
}
