import { localDay, type Ymd } from "@sagnex/domain";
import { useEffect, useState } from "react";

const CHECK_MS = 30_000;

/** 今天的日期。页面一直开着，过了半夜也会更新。 */
export function useToday(): Ymd {
  const [today, setToday] = useState(() => localDay(new Date()));
  useEffect(() => {
    const timer = setInterval(() => setToday(localDay(new Date())), CHECK_MS);
    return () => clearInterval(timer);
  }, []);
  return today;
}
