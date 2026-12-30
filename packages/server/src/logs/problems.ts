import { type LogProblem, MOST_LOG_PROBLEMS } from "@sagnex/domain";
import { type Fault, faultSchema, sameFault } from "./entry.ts";

/** 一行日志是出错的就读出来。写到一半断电的、以后版本写的，读不懂就跳过。 */
function faultIn(line: string): Fault | null {
  if (!line.includes('"kind":"error"')) return null;
  try {
    return faultSchema.parse(JSON.parse(line));
  } catch {
    return null;
  }
}

/** 日志-11：同一个错合成一条，最近出过的在前。 */
export function problemsIn(text: string): LogProblem[] {
  const found = new Map<string, LogProblem>();
  for (const line of text.split("\n")) {
    const fault = faultIn(line);
    if (!fault) continue;
    const { at, place, page, name, text: words, trace, version, times } = fault;
    const id = sameFault(fault);
    const before = found.get(id);
    found.set(id, { id, place, page, name, text: words, trace, version, times: times + (before?.times ?? 0), first: before?.first ?? at, last: before && before.last > at ? before.last : at });
  }
  return [...found.values()].toSorted((a, b) => (a.last < b.last ? 1 : -1)).slice(0, MOST_LOG_PROBLEMS);
}
