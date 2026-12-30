import type { FocusCardView, Task } from "@sagnex/domain";
import { createStore, useStore } from "@/base/store";

/** 每张卡片聚焦在哪个任务上。离开页面再回来，仍停在原来的位置。 */
const picks = createStore<ReadonlyMap<string, string>>(new Map());

/** 选过的任务已经不能聚焦时，回到默认的：先选进行中的，再选已暂停的（聚焦-9）。 */
export function resolvePick({ streams }: Pick<FocusCardView, "streams">, picked: string | undefined) {
  const found = streams.findIndex(({ tasks }) => tasks.some((task) => task.id === picked));
  const streamIndex = Math.max(0, found);
  const taskIndex = Math.max(0, streams[streamIndex]?.tasks.findIndex((task) => task.id === picked) ?? 0);
  return { streamIndex, taskIndex };
}

export function usePick(view: FocusCardView) {
  const picked = useStore(picks).get(view.card.id);
  const pick = (task: Task | undefined) => {
    if (task) picks.set(new Map(picks.get()).set(view.card.id, task.id));
  };
  return { ...resolvePick(view, picked), pick };
}
