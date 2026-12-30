import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type { MiddlewareHandler } from "hono";

/** 界面是哪一次打包的。更新程序以后会变，打开着的旧页面据此重新打开（补-10）。还没打包时为空。 */
export function buildOf(webRoot: string): string {
  const file = path.join(webRoot, "index.html");
  return existsSync(file) ? createHash("sha256").update(readFileSync(file)).digest("hex").slice(0, 12) : "";
}

/** 带编号的文件内容不会变，可以一直留着；页面本身每次都要问有没有新的。 */
export const cachePages: MiddlewareHandler = async (c, next) => {
  await next();
  c.header("cache-control", c.res.ok && c.req.path.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "no-cache");
};
