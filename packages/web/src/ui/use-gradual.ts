import { useEffect, useState } from "react";
import { isReturning } from "@/base/returning";

/** 东西很多时分批画：先画 step 个，之后每一帧再加 step 个，页面马上就能出来。后退回来时一次画完，才能回到原来滚到的地方。返回现在画到第几个。 */
export function useGradual(total: number, step: number): number {
  const [count, setCount] = useState(() => (isReturning() ? total : step));
  const waiting = count < total;
  useEffect(() => {
    if (!waiting) return;
    const frame = requestAnimationFrame(() => setCount((now) => now + step));
    return () => cancelAnimationFrame(frame);
  }, [waiting, count, step]);
  return count;
}
