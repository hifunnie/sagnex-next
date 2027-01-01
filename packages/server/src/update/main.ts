import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { copyDatabase, restoreDatabase } from "./database.ts";
import { becomesOpen, isOpen, tryOut } from "./program.ts";
import { git, npm, UpdateProblem } from "./run.ts";
import { placeOf, runningService, type Service } from "./service.ts";
import { type Before, forget, interrupted, putBack, remember, savedDatabase, setAside, settle } from "./set-aside.ts";

const ROOT = fileURLToPath(new URL("../../../..", import.meta.url)).replace(/[\\/]$/, "");
/** 部署-28：要不要用新版把内容读一遍。 */
const READ = process.argv.includes("--read");
const say = (text: string) => console.log(text);
/** 版本号后面带上提交编号：两次发布之间也可能有新代码。 */
function versionNow(): string {
  const { version } = JSON.parse(readFileSync(path.join(ROOT, "package.json"), "utf8")) as { version: string };
  return `${version}（${git(ROOT, "查看现在的版本", "rev-parse", "--short", "HEAD")}）`;
}
const reasonOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** 按 Ctrl + C 或断开远程连接时，正在做的那一步会停下，然后照常退回，不会停在一半。 */
let asked = false;
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) process.on(signal, () => (asked = true));
for (const stream of [process.stdout, process.stderr]) stream.on("error", () => undefined);

async function step(text: string, work: () => unknown): Promise<void> {
  say(text);
  await work();
  // 让排着队的信号先到。
  await new Promise((resolve) => setImmediate(resolve));
  if (asked) throw new UpdateProblem("你中断了更新。");
}

/** 部署-27：能不能更新。返回新版的编号，已经是最新的为 null。 */
function findNew(): string | null {
  const inside = git(ROOT, "找到 Git 仓库（要先装好 Git，并且是用 git clone 取的代码）", "rev-parse", "--show-prefix");
  if (inside) throw new UpdateProblem("这个文件夹不是用 git clone 取的，不能这样更新。");
  const changed = git(ROOT, "查看改动", "status", "--porcelain", "--untracked-files=no");
  if (changed) throw new UpdateProblem(`程序文件被改过，更新会和它们冲突，所以没有更新：\n${changed}\n不要这些改动时，运行 git restore . 去掉它们，再更新。`);
  const upstream = git(ROOT, "查看分支", "for-each-ref", "--format=%(HEAD)%(upstream:short)", "refs/heads").split("\n").find((line) => line.startsWith("*"))?.slice(1);
  if (!upstream) throw new UpdateProblem("现在用的是某个固定的旧版。先运行 git switch main，再更新。");
  git(ROOT, "下载新版", "fetch", "--quiet");
  const [next, ours, theirs] = [git(ROOT, "查看新版", "rev-parse", upstream), ...git(ROOT, "比较版本", "rev-list", "--left-right", "--count", `HEAD...${upstream}`).split(/\s+/).map(Number)];
  if (theirs === 0) return null;
  if (ours !== 0) throw new UpdateProblem("这里的代码和新版各有各的改动，不能直接更新。");
  return next;
}

/** 部署-26：退回原来的版本，原来自动运行的重新启动。 */
async function goBack(before: Before, service: Service | null): Promise<void> {
  await putBack(ROOT, before);
  if (!service) return;
  service.start();
  if (!(await becomesOpen(service.port, service.hasFailed))) throw new UpdateProblem("旧版放回去了，但没有启动起来。运行 systemctl --user status sagnex 看原因。");
}

/** 退回，再把原因交出去。退回也出错时，两个原因都要说。 */
async function giveUp(reason: unknown, back: () => Promise<void>): Promise<never> {
  say("没有成功，正在退回原来的版本…");
  try {
    await back();
  } catch (error) {
    throw new UpdateProblem(`${reasonOf(reason)}\n退回时也出错了：${reasonOf(error)}`);
  }
  throw new UpdateProblem(`${reasonOf(reason)}\n已经退回原来的版本，数据没有变。`);
}

/** 正式启动。试过能启动，所以很少会走到退回。 */
async function startNew(service: Service, before: Before): Promise<void> {
  try {
    await step("启动新版…", () => service.start());
    if (!(await becomesOpen(service.port, service.hasFailed))) throw new UpdateProblem("新版启动后打不开。");
  } catch (error) {
    await giveUp(error, () => {
      service.stop();
      restoreDatabase(service.data, savedDatabase(ROOT));
      return goBack(before, service);
    });
  }
}

async function replace(next: string, before: Before, service: Service | null): Promise<void> {
  try {
    if (service) await step("停止 Sagnex…", () => service.stop());
    await step("安装…", async () => {
      await setAside(ROOT, before);
      git(ROOT, "换成新版的代码", "merge", "--ff-only", "--quiet", next);
      npm(ROOT, "安装", "ci", "--include=dev");
    });
    await step("打包…", () => npm(ROOT, "打包", "run", "build"));
    await step(READ ? "用数据的副本试着启动，并读一遍全部内容…" : "用数据的副本试着启动…", async () => {
      copyDatabase((service ?? placeOf(ROOT, process.env)).data, savedDatabase(ROOT));
      await tryOut(ROOT, savedDatabase(ROOT), READ);
    });
  } catch (error) {
    await giveUp(error, () => goBack(before, service));
  }
}

async function update(): Promise<void> {
  const unfinished = interrupted(ROOT);
  if (unfinished) {
    say("上次更新没有做完，先退回原来的版本…");
    await goBack(unfinished, unfinished.service ? runningService(ROOT, true) : null);
  }
  say("查看有没有新版…");
  const next = findNew();
  const old = versionNow();
  if (!next) return say(`已经是最新的：${old}`);
  const service = runningService(ROOT);
  const { port } = service ?? placeOf(ROOT, process.env);
  if (!service && (await isOpen(port))) throw new UpdateProblem(`Sagnex 还开着（端口 ${port}）。先在启动它的窗口里按 Ctrl + C 关掉，再更新。`);

  const before = remember(ROOT, git(ROOT, "查看现在的版本", "rev-parse", "HEAD"), service !== null);
  await replace(next, before, service);
  settle(ROOT);
  if (service) await startNew(service, before);
  forget(ROOT);
  say(`更新好了：${old} → ${versionNow()}。${service ? "已经重新启动，可以打开了。" : "现在可以启动：npm start"}`);
}

try {
  await update();
} catch (error) {
  console.error(`没有更新：${reasonOf(error)}`);
  process.exitCode = 1;
}
