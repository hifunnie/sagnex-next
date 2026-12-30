import { randomUUID } from "node:crypto";
import type { AgentToolName } from "@sagnex/domain/agent";

const PORT = Number(process.env["SAGNEX_PORT"] ?? 4320);
const HOME = `http://127.0.0.1:${PORT}`;
const TIMEOUT_MS = 15_000;
/** 这次连接的编号，撤销时用来认出哪些是自己做的（接口-20）。 */
const SESSION = randomUUID();

const NOT_RUNNING = `Sagnex 没有在运行（${HOME}）。请用户在 Sagnex 的文件夹里运行 npm start，再试一次。`;
const TOO_OLD = "正在运行的 Sagnex 还没有给 agent 用的接口。请用户更新并重新启动它。";

export interface Answer {
  ok: boolean;
  text: string;
}

/** 空的项不写，让 agent 少读一些。 */
const compact = (value: unknown) => JSON.stringify(value, (_, item: unknown) => item ?? undefined);

/** 把一次工具调用转给正在运行的 Sagnex。 */
export async function askSagnex(tool: AgentToolName, input: unknown): Promise<Answer> {
  let response: Response;
  try {
    response = await fetch(`${HOME}/api/agent/${SESSION}/${tool}`, {
      method: "POST",
      headers: { origin: HOME, "content-type": "application/json" },
      body: JSON.stringify(input),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    const slow = error instanceof Error && error.name === "TimeoutError";
    return { ok: false, text: slow ? "Sagnex 太久没有回应。改动可能已经写入，请先看一次再决定要不要重做。" : NOT_RUNNING };
  }
  const body = (await response.json().catch(() => ({ error: "NOT_FOUND" }))) as { error?: string };
  if (response.ok) return { ok: true, text: compact(body) };
  return { ok: false, text: body.error === "NOT_FOUND" ? TOO_OLD : (body.error ?? "出错了。") };
}
