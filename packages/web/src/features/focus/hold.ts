import type { FocusCardView } from "@sagnex/domain";
import { useState, useSyncExternalStore } from "react";

/** 原来就有的位置不变；新出现的，放到它该在的位置：新次序里它前面那个的后面。 */
export function holdOrder(held: readonly string[], fresh: readonly string[]): string[] {
  const order = held.filter((id) => fresh.includes(id));
  fresh.forEach((id, index) => {
    if (!order.includes(id)) order.splice(index === 0 ? 0 : order.indexOf(fresh[index - 1] as string) + 1, 0, id);
  });
  return order;
}

const watchLooking = (changed: () => void) => {
  document.addEventListener("visibilitychange", changed);
  return () => document.removeEventListener("visibilitychange", changed);
};
const isAway = () => document.visibilityState === "hidden";

/** 聚焦-19：正看着这一页时位置不变；离开这一页或切到别的窗口标签，才重新排。 */
export function useHeldOrder(views: readonly FocusCardView[]): FocusCardView[] {
  const away = useSyncExternalStore(watchLooking, isAway);
  const fresh = views.map(({ card }) => card.id);
  const [held, setHeld] = useState(fresh);
  const order = away ? fresh : holdOrder(held, fresh);
  if (order.join() !== held.join()) setHeld(order);
  return order.flatMap((id) => views.find(({ card }) => card.id === id) ?? []);
}
