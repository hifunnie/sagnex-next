import { type RefObject, useLayoutEffect, useState } from "react";
import type { Size } from "./pack";

/**
 * 一块地方现在有多大，窗口变化时跟着变。
 * later 表示不急着知道：先让页面的其他部分出来，下一帧再给，用在里面要算很久的地方。
 */
export function useSize(ref: RefObject<HTMLElement | null>, later = false): Size | null {
  const [size, setSize] = useState<Size | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setSize({ width: el.clientWidth, height: el.clientHeight });
    if (!later) measure();
    const resized = new ResizeObserver(measure);
    resized.observe(el);
    return () => resized.disconnect();
  }, [ref, later]);
  return size;
}
