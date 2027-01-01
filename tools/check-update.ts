import { type ChildProcess, execFileSync, spawn, spawnSync } from "node:child_process";
import { appendFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as wait } from "node:timers/promises";

/** 用真的 Sagnex 更新两次：一次成功，一次新版是坏的。全在临时文件夹里，用提交过的代码。自动测试在三个系统上都运行它。 */
const PORT = "43977";
const HEALTH = `http://127.0.0.1:${PORT}/api/health`;
const folder = mkdtempSync(path.join(tmpdir(), "sagnex-check-"));
const [origin, root] = [path.join(folder, "origin"), path.join(folder, "sagnex")];
const npmCli = process.env["npm_execpath"] ?? "";
const env = { ...process.env, SAGNEX_PORT: PORT, SAGNEX_LOGIN: "", SAGNEX_ADDRESS: "" };

const git = (cwd: string, ...args: string[]) => execFileSync("git", ["-c", "user.name=check", "-c", "user.email=check@example.com", ...args], { cwd, encoding: "utf8" }).trim();
const npm = (...args: string[]) => spawnSync(process.execPath, [npmCli, ...args], { cwd: root, env, encoding: "utf8" });
function expect(what: string, fine: boolean, more = ""): void {
  console.log(`${fine ? "通过" : "没通过"}  ${what}`);
  if (!fine) throw new Error(`${what}\n${more}`);
}
const isOpen = () => fetch(HEALTH).then((res) => res.ok, () => false);

async function whileRunning(use: () => Promise<void>): Promise<void> {
  const child: ChildProcess = spawn(process.execPath, ["packages/server/src/main.ts"], { cwd: root, env, stdio: "inherit" });
  const closed = new Promise((resolve) => child.once("close", resolve));
  try {
    for (let left = 120; left > 0 && !(await isOpen()); left -= 1) await wait(250);
    expect("能打开", await isOpen());
    await use();
  } finally {
    child.kill();
    await closed;
  }
}
const command = (name: string, input: object) =>
  fetch(`http://127.0.0.1:${PORT}/api/commands/${name}`, { method: "POST", headers: { origin: `http://127.0.0.1:${PORT}`, "content-type": "application/json" }, body: JSON.stringify(input) });
const hasPlan = async () => (await (await fetch(`http://127.0.0.1:${PORT}/api/workspace`)).text()).includes("更新前写的");

function release(change: () => void): string {
  change();
  git(origin, "commit", "-qam", "新版");
  return git(origin, "rev-parse", "HEAD");
}

try {
  git(folder, "clone", "-q", path.resolve(import.meta.dirname, ".."), origin);
  git(origin, "switch", "-q", "-C", "main");
  git(folder, "clone", "-q", origin, root);
  for (const args of [["ci"], ["run", "build"]]) {
    const { status, stdout, stderr } = npm(...args);
    expect(`准备：npm ${args.join(" ")}`, status === 0, stdout + stderr);
  }
  let good = "";
  await whileRunning(async () => {
    expect("写一张卡片", (await command("create-card", { id: "c1", title: "更新前写的", description: null, tagIds: [] })).ok);
    expect("没有新版时不动", npm("run", "update").stdout.includes("已经是最新的"));
    good = release(() => appendFileSync(path.join(origin, "README.md"), "\n"));
    expect("还开着时不更新", npm("run", "update").stderr.includes("还开着"));
  });

  const done = npm("run", "update");
  console.log(done.stdout);
  expect("更新成功", done.status === 0 && git(root, "rev-parse", "HEAD") === good, done.stderr);
  await whileRunning(async () => expect("内容还在", await hasPlan()));

  const main = path.join("packages", "server", "src", "main.ts");
  release(() => writeFileSync(path.join(origin, main), `throw new Error("故意坏掉");\n${readFileSync(path.join(origin, main), "utf8")}`));
  const failed = npm("run", "update");
  console.log(failed.stdout, failed.stderr);
  expect("新版是坏的，自动退回", failed.status === 1 && failed.stderr.includes("故意坏掉") && git(root, "rev-parse", "HEAD") === good && git(root, "status", "--porcelain") === "", failed.stderr);
  await whileRunning(async () => expect("退回后内容还在", await hasPlan()));
} finally {
  rmSync(folder, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
}
