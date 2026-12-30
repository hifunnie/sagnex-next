import type { PastRange } from "@sagnex/domain";
import { createStore, useStore } from "@/base/store";

interface PastView {
  range: PastRange;
  /** 只看哪张卡片。null 是全部 */
  cardId: string | null;
  speed: number;
  /** 全貌：所有任务都清楚，包括那时还没有的 */
  whole: boolean;
}

/** “过去”页选了什么。去别的页面再回来还在，关掉网页后回到默认。时间不记，每次停在最新一天（过去-5）。 */
const store = createStore<PastView>({ range: "quarter", cardId: null, speed: 1, whole: false });

export const usePastView = () => useStore(store);
export const setPastView = (change: Partial<PastView>) => store.set({ ...store.get(), ...change });
