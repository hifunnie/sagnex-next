import { randomUUID } from "node:crypto";
import type { AgentToolName } from "@sagnex/domain/agent";

const TIMEOUT_MS = 15_000;
/** 这次连接的编号，撤销时用来认出哪些是自己做的（接口-20）。 */
const SESSION = randomUUID();

const TOO_OLD = "正在运行的 Sagnex 还没有给 agent 用的接口。请用户更新并重新启动它。";

export interface Answer {
  ok: boolean;
  text: string;
}

/** 空的项不写，让 agent 少读一些。 */
const compact = (value: unknown) => JSON.stringify(value, (_, item: unknown) => item ?? undefined);

/** 连哪一份 Sagnex：没写 SAGNEX_URL 时是本机的。写得不对时抛出原因（部署-16）。 */
export function homeOf(settings: Readonly<Record<string, string | undefined>>): { home: string; local: boolean } {
  const text = settings["SAGNEX_URL"] || `http://127.0.0.1:${settings["SAGNEX_PORT"] ?? "4320"}`;
  const url = URL.parse(text);
  const local = url?.protocol === "http:" && ["127.0.0.1", "localhost"].includes(url.hostname);
  if (!url || url.href !== `${url.origin}/` || !(local || url.protocol === "https:")) {
    throw new Error(`SAGNEX_URL 写得不对（${text}）。要以 https:// 开头，只写到域名，例如 https://plan.example.ts.net。请用户改好再试。`);
  }
  return { home: url.origin, local };
}

/** 部署-18：连不上时，说明是连哪里、该检查什么。 */
const notReached = (home: string, local: boolean) =>
  local
    ? `Sagnex 没有在运行（${home}）。请用户在 Sagnex 的文件夹里运行 npm start，再试一次。`
    : `连不上 ${home} 的 Sagnex。请用户检查：这台电脑有没有登录 Tailscale，那台机器有没有开着，Sagnex 有没有在运行。`;

/** 转发的服务找不到后面的程序 */
const NOT_BEHIND = [502, 503, 504];

/** 把一次工具调用转给正在运行的 Sagnex。 */
export async function askSagnex(tool: AgentToolName, input: unknown, settings = process.env): Promise<Answer> {
  let home: string;
  let local: boolean;
  try {
    ({ home, local } = homeOf(settings));
  } catch (error) {
    return { ok: false, text: (error as Error).message };
  }
  let response: Response;
  try {
    response = await fetch(`${home}/api/agent/${SESSION}/${tool}`, {
      method: "POST",
      headers: { origin: home, "content-type": "application/json" },
      body: JSON.stringify(input),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    const slow = error instanceof Error && error.name === "TimeoutError";
    return { ok: false, text: slow ? "Sagnex 太久没有回应。改动可能已经写入，请先看一次再决定要不要重做。" : notReached(home, local) };
  }
  if (NOT_BEHIND.includes(response.status)) return { ok: false, text: notReached(home, local) };
  const body = (await response.json().catch(() => ({ error: "NOT_FOUND" }))) as { error?: string };
  if (response.ok) return { ok: true, text: compact(body) };
  return { ok: false, text: body.error === "NOT_FOUND" ? TOO_OLD : (body.error ?? "出错了。") };
}
