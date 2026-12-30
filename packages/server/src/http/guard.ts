import type { Context, MiddlewareHandler } from "hono";
import type { Access } from "../access/index.ts";
import { type Answer, refuse, type Visit } from "../access/login.ts";
import type { Logs } from "../logs/logs.ts";
import { refusalPage } from "./refusal-page.ts";

const READ_METHODS = new Set(["GET", "HEAD"]);
/** 只说程序在不在运行，不含任何内容，所以不用登录（部署-3） */
const OPEN_PATH = "/api/health";

/** 有其中一项，就说明是转发进来的。 */
const FORWARDED = ["forwarded", "via", "x-forwarded-for", "x-forwarded-host", "x-forwarded-proto", "x-real-ip", "tailscale-user-login"];

/** 不能进来：接口给原因，页面给一句说明。 */
function turnAway(c: Context, reason: string, status: 401 | 403): Response {
  c.header("cache-control", "no-store");
  return c.req.path.startsWith("/api/") ? c.json({ error: reason }, status) : c.html(refusalPage(reason), status);
}

/** 部署-6：出错或拿不准时，不能进来。 */
async function ask(check: Access["check"], visit: Visit, logs: Logs): Promise<Answer> {
  try {
    return await check(visit);
  } catch (error) {
    logs.fault("login", error);
    return refuse("没能确认你是谁，请稍后再打开。");
  }
}

/** 是不是自己页面发的。own 是自己页面的来源。没问题时返回 null。 */
function foreign(c: Context, own: string | undefined): Response | null {
  const origin = c.req.header("origin");
  if (origin !== undefined && origin !== own) return c.json({ error: "ORIGIN_NOT_ALLOWED" }, 403);
  if (READ_METHODS.has(c.req.method)) return null;
  if (origin === undefined) return c.json({ error: "ORIGIN_REQUIRED" }, 403);
  const type = c.req.header("content-type")?.split(";")[0]?.trim();
  return type === "application/json" ? null : c.json({ error: "JSON_REQUIRED" }, 415);
}

/**
 * 每个请求都要过三道（docs/08 第二节）：
 * 地址对不对，挡住冒用域名的读取；人能不能进来，由登录方式决定；写入是不是自己页面发的，挡住其他网页。
 */
export function guard({ port, address, check }: Access, logs: Logs): MiddlewareHandler {
  const localHosts = new Set([`127.0.0.1:${port}`, `localhost:${port}`]);

  return async (c, next) => {
    const host = c.req.header("host") ?? "";
    if (!localHosts.has(host) && host !== address?.host) return turnAway(c, "不能从这个地址打开 Sagnex，请检查地址有没有写错。", 403);

    const local = localHosts.has(host) && FORWARDED.every((name) => c.req.header(name) === undefined);
    if (c.req.path !== OPEN_PATH) {
      const answer = await ask(check, { local, header: (name) => c.req.header(name) }, logs);
      if (!answer.ok) return turnAway(c, answer.reason, 401);
    }

    const problem = foreign(c, local ? `http://${host}` : address?.origin);
    return problem ?? next();
  };
}
