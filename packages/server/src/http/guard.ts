import type { MiddlewareHandler } from "hono";

const READ_METHODS = new Set(["GET", "HEAD"]);

/**
 * 只接受本程序自己页面发来的请求。
 * 检查 Host 可以挡住冒用域名的读取，检查 Origin 可以挡住其他网页的写入。
 */
export function guard(port: number): MiddlewareHandler {
  const hosts = new Set([`127.0.0.1:${port}`, `localhost:${port}`]);
  const origins = new Set([...hosts].map((host) => `http://${host}`));

  return async (c, next) => {
    if (!hosts.has(c.req.header("host") ?? "")) {
      return c.json({ error: "HOST_NOT_ALLOWED" }, 403);
    }
    const origin = c.req.header("origin");
    if (origin !== undefined && !origins.has(origin)) {
      return c.json({ error: "ORIGIN_NOT_ALLOWED" }, 403);
    }
    if (READ_METHODS.has(c.req.method)) return next();
    if (origin === undefined) {
      return c.json({ error: "ORIGIN_REQUIRED" }, 403);
    }
    const type = c.req.header("content-type")?.split(";")[0]?.trim();
    if (type !== "application/json") {
      return c.json({ error: "JSON_REQUIRED" }, 415);
    }
    return next();
  };
}
