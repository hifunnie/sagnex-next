import { useEffect, useEffectEvent } from "react";

type Handler = () => void;
const stack: Handler[] = [];

function onKeyDown(event: KeyboardEvent) {
  // 正在用输入法选字时，Esc 是给输入法的。
  if (event.key !== "Escape" || event.isComposing || event.defaultPrevented) return;
  const top = stack.at(-1);
  if (!top) return;
  event.preventDefault();
  top();
}

/** 打开多层时，按一次 Esc 只关闭最上面的一层。 */
export function useEscape(open: boolean, onEscape: Handler) {
  const handle = useEffectEvent(onEscape);
  useEffect(() => {
    if (!open) return;
    const entry = () => handle();
    stack.push(entry);
    if (stack.length === 1) document.addEventListener("keydown", onKeyDown);
    return () => {
      stack.splice(stack.indexOf(entry), 1);
      if (stack.length === 0) document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);
}
