import { spawn } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { DATABASE } from "./database.ts";
import { lastLines, UpdateProblem } from "./run.ts";

const ANSWER_MS = 2000;
const START_MS = 60_000;
const READ_MS = 300_000;
const PAUSE_MS = 250;

/** 这个端口上的 Sagnex 能不能打开。 */
export async function isOpen(port: number): Promise<boolean> {
  try {
    const answer = await fetch(`http://127.0.0.1:${port}/api/health`, { signal: AbortSignal.timeout(ANSWER_MS) });
    return answer.ok && ((await answer.json()) as { ok?: unknown }).ok === true;
  } catch {
    return false;
  }
}

/** 等到能打开为止。已经停了，或等太久，就是没成功。 */
export async function becomesOpen(port: number, hasStopped: () => boolean): Promise<boolean> {
  for (const end = Date.now() + START_MS; Date.now() < end && !hasStopped(); ) {
    if (await isOpen(port)) return true;
    await wait(PAUSE_MS);
  }
  return false;
}

/** 全部内容都读得出来，并且合乎新版的格式。页面打开时读的也是它。 */
async function readsAll(port: number): Promise<boolean> {
  try {
    const answer = await fetch(`http://127.0.0.1:${port}/api/workspace`, { signal: AbortSignal.timeout(READ_MS) });
    await answer.arrayBuffer();
    return answer.ok;
  } catch {
    return false;
  }
}

const freePort = () =>
  new Promise<number>((resolve, reject) => {
    const server = createServer().once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      server.close(() => resolve(typeof address === "object" && address ? address.port : 0));
    });
  });

/** 部署-25：用数据的副本和临时的端口启动一次，能打开才算好。只有数据库，没有备份服务，所以不会往外备份。read：还要读得出全部内容（部署-28）。 */
export async function tryOut(root: string, saved: string, read: boolean): Promise<void> {
  const folder = mkdtempSync(path.join(tmpdir(), "sagnex-update-"));
  if (existsSync(saved)) copyFileSync(saved, path.join(folder, DATABASE));
  const port = await freePort();
  const env = { ...process.env, SAGNEX_DATA_DIR: folder, SAGNEX_PORT: String(port), SAGNEX_LOGIN: "", SAGNEX_ADDRESS: "", SAGNEX_ACCOUNT: "" };
  const child = spawn(process.execPath, ["packages/server/src/main.ts"], { cwd: root, env, stdio: ["ignore", "ignore", "pipe"], windowsHide: true });
  let said = "";
  child.stderr.setEncoding("utf8").on("data", (text: string) => (said += text));
  let stopped = false;
  const closed = new Promise<void>((resolve) => child.once("close", () => ((stopped = true), resolve())));
  try {
    if (!(await becomesOpen(port, () => stopped))) throw new UpdateProblem(`新版启动不了。\n${lastLines(said)}`);
    if (read && !(await readsAll(port))) throw new UpdateProblem(`新版读不出你的全部内容。\n${lastLines(said)}`);
  } finally {
    child.kill();
    await closed;
    rmSync(folder, { recursive: true, force: true, maxRetries: 20, retryDelay: PAUSE_MS });
  }
}
