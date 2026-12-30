import type { EventEmitter } from "node:events";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { secureHeaders } from "hono/secure-headers";
import type { Access } from "../access/index.ts";
import type { BackupKeeper } from "../backup/keeper.ts";
import type { Logs } from "../logs/logs.ts";
import type { Storage } from "../storage/database.ts";
import { createApi } from "./api.ts";
import { guard } from "./guard.ts";
import { buildOf, cachePages } from "./pages.ts";
import { REFUSAL_STYLE } from "./refusal-page.ts";

const MAX_BODY_BYTES = 20 * 1024 * 1024;

export interface AppOptions {
  storage: Storage;
  keeper: BackupKeeper;
  /** 数据和备份服务有变化时，从这里通知打开着的页面 */
  changes: EventEmitter;
  /** 谁能从哪里打开 */
  access: Access;
  logs: Logs;
  /** 编译好的界面所在的文件夹 */
  webRoot: string;
}

export function createApp({ storage, keeper, changes, access, logs, webRoot }: AppOptions): Hono {
  const app = new Hono();
  app.use(
    secureHeaders({
      contentSecurityPolicy: {
        defaultSrc: ["'self'"],
        styleSrc: ["'self'", REFUSAL_STYLE],
        objectSrc: ["'none'"],
        baseUri: ["'none'"],
        frameAncestors: ["'none'"],
      },
    }),
  );
  app.use(guard(access, logs));
  app.use(bodyLimit({ maxSize: MAX_BODY_BYTES }));

  app.route("/api", createApi({ storage, keeper, changes, logs, build: buildOf(webRoot) }));
  app.all("/api/*", (c) => c.json({ error: "NOT_FOUND" }, 404));

  app.use(cachePages);
  app.use(serveStatic({ root: webRoot }));
  app.get("*", serveStatic({ root: webRoot, path: "index.html" }));
  return app;
}
