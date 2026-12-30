import type { EventEmitter } from "node:events";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { secureHeaders } from "hono/secure-headers";
import type { BackupKeeper } from "../backup/keeper.ts";
import type { Storage } from "../storage/database.ts";
import { createApi } from "./api.ts";
import { guard } from "./guard.ts";
import { buildOf, cachePages } from "./pages.ts";

const MAX_BODY_BYTES = 20 * 1024 * 1024;

export interface AppOptions {
  storage: Storage;
  keeper: BackupKeeper;
  /** 数据和备份服务有变化时，从这里通知打开着的页面 */
  changes: EventEmitter;
  port: number;
  /** 编译好的界面所在的文件夹 */
  webRoot: string;
}

export function createApp({ storage, keeper, changes, port, webRoot }: AppOptions): Hono {
  const app = new Hono();
  app.use(
    secureHeaders({
      contentSecurityPolicy: {
        defaultSrc: ["'self'"],
        objectSrc: ["'none'"],
        baseUri: ["'none'"],
        frameAncestors: ["'none'"],
      },
    }),
  );
  app.use(guard(port));
  app.use(bodyLimit({ maxSize: MAX_BODY_BYTES }));

  app.route("/api", createApi({ storage, keeper, changes, build: buildOf(webRoot) }));
  app.all("/api/*", (c) => c.json({ error: "NOT_FOUND" }, 404));

  app.use(cachePages);
  app.use(serveStatic({ root: webRoot }));
  app.get("*", serveStatic({ root: webRoot, path: "index.html" }));
  return app;
}
