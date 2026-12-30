import type { EventEmitter } from "node:events";
import { logChangeSchema, pageFaultSchema, pageStuckSchema } from "@sagnex/domain";
import { Hono, type MiddlewareHandler } from "hono";
import type { Entry } from "../logs/entry.ts";
import type { Logs } from "../logs/logs.ts";

const NOT_FOUND = 404;

/** 日志-2：“详细”时记下每次操作用了多久。平常什么都不做。 */
export const timed = (logs: Logs, type: Extract<Entry, { kind: "work" }>["type"]): MiddlewareHandler => async (c, next) => {
  if (!logs.detailed) return next();
  const start = performance.now();
  await next();
  // 没有这种操作时，名称是别人随便写的，不记。
  if (c.res.status === NOT_FOUND) return;
  logs.add({ kind: "work", type, name: c.req.param("name") ?? c.req.param("tool") ?? null, status: c.res.status, ms: Math.round(performance.now() - start) });
};

/** 设置里的“日志”页，以及页面报来的错。 */
export function createLogApi(logs: Logs, changes: EventEmitter): Hono {
  const api = new Hono();
  api.use(async (c, next) => {
    await next();
    c.header("cache-control", "no-store");
  });

  api.get("/", (c) => c.json(logs.view()));
  api.post("/settings", async (c) => {
    logs.change(logChangeSchema.parse(await c.req.json()));
    changes.emit("logs");
    return c.json(logs.view());
  });
  api.post("/clear", (c) => {
    logs.clear();
    return c.json(logs.view());
  });
  api.get("/file", (c) => c.body(logs.read(), 200, { "content-type": "text/plain; charset=utf-8", "content-disposition": "attachment" }));

  api.post("/page", async (c) => {
    const { page, name, message, stack } = pageFaultSchema.parse(await c.req.json());
    logs.fault("page", Object.assign(new Error(message), { name, stack }), page);
    return c.json({});
  });
  api.post("/stuck", async (c) => {
    const stuck = pageStuckSchema.parse(await c.req.json());
    if (logs.detailed) logs.add({ kind: "stuck", ...stuck });
    return c.json({});
  });
  return api;
}
