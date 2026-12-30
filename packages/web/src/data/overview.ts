import { type Filter, NO_FILTER, PRESETS, type Sort } from "@sagnex/domain";
import { createStore, useStore } from "@/base/store";

interface OverviewState {
  filter: Filter;
  sort: Sort;
  /** 卡片还是关系图。切换时条件不变（全部-6） */
  view: "cards" | "graph";
  /** 关系图里拖过的卡片放在哪里 */
  moved: ReadonlyMap<string, { x: number; y: number }>;
}

/** “全部”页选了什么。去别的页面再回来还在，关掉网页后回到默认。 */
const store = createStore<OverviewState>({ filter: PRESETS[0]?.filter ?? NO_FILTER, sort: "priority", view: "cards", moved: new Map() });

export const useOverview = () => useStore(store);
export const setOverview = (change: Partial<OverviewState>) => store.set({ ...store.get(), ...change });
export const setFilter = (change: Partial<Filter>) => setOverview({ filter: { ...store.get().filter, ...change } });
/** 标签合并后，正在用的筛选也改用留下的那个。 */
export function replaceFilterTag(from: string, to: string): void {
  const { tagIds } = store.get().filter;
  if (tagIds.includes(from)) setFilter({ tagIds: [...new Set(tagIds.map((id) => (id === from ? to : id)))] });
}
export const moveCard = (id: string, to: { x: number; y: number }) => setOverview({ moved: new Map(store.get().moved).set(id, to) });
