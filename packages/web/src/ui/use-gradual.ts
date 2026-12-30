import { useEffect, useState } from "react";

/** 东西很多时分批画：先画 step 个，之后每一帧再加 step 个，页面马上就能出来。返回现在画到第几个。 */
export function useGradual(total: number, step: number): number {
  const [count, setCount] = useState(step);
  const waiting = count < total;
  useEffect(() => {
    if (!waiting) return;
    const frame = requestAnimationFrame(() => setCount((now) => now + step));
    return () => cancelAnimationFrame(frame);
  }, [waiting, count, step]);
  return count;
}
