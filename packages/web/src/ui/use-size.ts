import { type RefObject, useLayoutEffect, useState } from "react";
import type { Size } from "./pack";

/** 一块地方现在有多大，窗口变化时跟着变。 */
export function useSize(ref: RefObject<HTMLElement | null>): Size | null {
  const [size, setSize] = useState<Size | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setSize({ width: el.clientWidth, height: el.clientHeight });
    measure();
    const resized = new ResizeObserver(measure);
    resized.observe(el);
    return () => resized.disconnect();
  }, [ref]);
  return size;
}
