import { type RefObject, useEffect } from "react";
import { showToast } from "./toast";

/** 框里有字、还没保存的地方 */
const holding = new Set<object>();

/** 有没有写到一半的内容。有的时候，快捷键也不打开别的东西。 */
export const hasUnsaved = () => holding.size > 0;

/** 底部提示里的“重试”和“撤销”仍然能点 */
const ALWAYS = '[role="status"], [role="alert"]';

/** 抽屉-3：框里有字时，点外面不起作用，提示先保存或取消，光标回到框里。 */
export function useUnsaved(active: boolean, root: RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (!active) return;
    const isOutside = ({ target }: Event) => !root.current?.contains(target as Node) && !(target as Element).closest?.(ALWAYS);
    const onDown = (event: Event) => {
      if (isOutside(event)) event.stopPropagation();
    };
    const onClick = (event: Event) => {
      if (!isOutside(event)) return;
      event.preventDefault();
      event.stopPropagation();
      showToast("写的内容还没有保存，请先保存或取消");
      root.current?.querySelector<HTMLElement>("input, textarea")?.focus({ preventScroll: true });
    };
    holding.add(root);
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("click", onClick, true);
    return () => {
      holding.delete(root);
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("click", onClick, true);
    };
  }, [active, root]);
}
