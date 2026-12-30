import type { LogChange, LogView, PageFault, PageStuck } from "@sagnex/domain";
import { localDay } from "@sagnex/domain";
import { createStore, useStore } from "@/base/store";
import { saveAs } from "./backup";
import { onEvent } from "./live";
import { currentPage } from "./route";
import { CommandError, post } from "./workspace";

/** 打开一次页面最多报这么多，免得一直出错时一直报 */
const MOST_FAULTS = 20;
let sent = 0;

/** 报给服务。没报成也不要紧，不能因此影响使用（日志-10）。 */
const tell = (path: string, body: PageFault | PageStuck) =>
  void fetch(`/api/logs/${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), keepalive: true }).catch(() => undefined);

/** 页面出错了。已经给用户说明过的，和浏览器自己取消的动画，不算软件的问题。 */
export function noteFault(error: unknown): void {
  if (!(error instanceof Error) || error instanceof CommandError || error.name === "AbortError" || sent >= MOST_FAULTS) return;
  sent += 1;
  tell("page", { page: currentPage(), name: error.name.slice(0, 100), message: error.message.slice(0, 2000), stack: (error.stack ?? "").slice(0, 8000) });
}

const STUCK_MS = 100;
/** 日志-2：“详细”时留意页面有没有卡住。 */
const stuck =
  typeof PerformanceObserver === "undefined"
    ? null
    : new PerformanceObserver((list) => {
        const longest = Math.max(...list.getEntries().map((entry) => entry.duration));
        if (longest >= STUCK_MS) tell("stuck", { page: currentPage(), ms: Math.round(longest) });
      });

/** 打开页面时调用一次：没人处理的错都记下来。 */
export function watchFaults(): void {
  window.addEventListener("error", (event) => noteFault(event.error));
  window.addEventListener("unhandledrejection", (event) => noteFault(event.reason));
  onEvent("logs", (mode) => {
    stuck?.disconnect();
    if (mode === "detail") stuck?.observe({ type: "longtask" });
  });
}

/** 还没读到时为 null。 */
const store = createStore<LogView | null>(null);
export const useLogs = () => useStore(store);

async function read(path: string): Promise<Response> {
  const res = await fetch(`/api/logs${path}`).catch(() => null);
  if (!res?.ok) throw new CommandError("没有读到日志，请确认程序还开着。", true);
  return res;
}

export const refreshLogs = async () => store.set((await (await read("")).json()) as LogView);
export const changeLogs = async (change: LogChange) => store.set(await post<LogView>("logs/settings", JSON.stringify(change)));
export const clearLogs = async () => store.set(await post<LogView>("logs/clear", "{}"));

/** 日志-13：存成一个文件，返回文件名。 */
export async function downloadLogs(): Promise<string> {
  const name = `sagnex-日志-${localDay(new Date())}.txt`;
  saveAs(await (await read("/file")).blob(), name);
  return name;
}
