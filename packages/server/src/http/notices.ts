import type { EventEmitter } from "node:events";
import type { Handler } from "hono";
import { streamSSE } from "hono/streaming";
import type { Logs } from "../logs/logs.ts";

const HEARTBEAT_MS = 30_000;

export interface NoticeOptions {
  changes: EventEmitter;
  logs: Logs;
  build: string;
  /** 数据现在是第几版 */
  versionNow: () => number;
}

/** 一直连着页面：别的窗口改了数据、备份服务有变化、日志换了“平常”“详细”时通知它，每 30 秒报一次平安。 */
export const notices = ({ changes, logs, build, versionNow }: NoticeOptions): Handler => (c) =>
  streamSSE(c, async (stream) => {
    const tell = {
      change: () => void stream.writeSSE({ event: "change", data: String(versionNow()) }),
      services: () => void stream.writeSSE({ event: "services", data: "" }),
      // “详细”时页面才留意有没有卡住（日志-2）。
      logs: () => void stream.writeSSE({ event: "logs", data: logs.detailed ? "detail" : "" }),
    };
    for (const [event, send] of Object.entries(tell)) changes.on(event, send);
    stream.onAbort(() => {
      for (const [event, send] of Object.entries(tell)) changes.off(event, send);
    });
    while (!stream.aborted) {
      await stream.writeSSE({ event: "heartbeat", data: build });
      tell.logs();
      await stream.sleep(HEARTBEAT_MS);
    }
  });
