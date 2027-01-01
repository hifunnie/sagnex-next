import { type SpawnSyncReturns, spawn, spawnSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { setTimeout as wait } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { beforeEach, describe, expect, it, onTestFinished } from "vitest";
import { temporaryFolder } from "../testing.ts";

/** 假的 Sagnex：只依赖自己里面的一个包，不用上网。UPGRADE 会升级数据库；BROKEN 启动不了；PICKY 只在真的数据上启动不了；UNREADABLE 读不出内容。 */
const PROGRAM = `
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { DatabaseSync } from "node:sqlite";
import "part";
const has = (word) => existsSync("flags") && readFileSync("flags", "utf8").includes(word);
const folder = process.env.SAGNEX_DATA_DIR ?? "data";
if (!existsSync("packages/web/dist/index.html")) throw new Error("没有打包");
const db = new DatabaseSync(folder + "/sagnex.sqlite");
if (!has("UPGRADE") && db.prepare("PRAGMA user_version").get().user_version === 2) throw new Error("数据库太新");
if (has("UPGRADE")) db.exec("PRAGMA user_version = 2");
if (has("BROKEN") || (has("PICKY") && folder === "data")) { console.error("故意坏掉"); process.exit(1); }
createServer(({ url }, res) => Object.assign(res, { statusCode: has("UNREADABLE") && url === "/api/workspace" ? 500 : 200 }).setHeader("content-type", "application/json").end('{"ok":true}')).listen(Number(process.env.SAGNEX_PORT ?? 4320), "127.0.0.1");
`;
const BUILD = `
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
if (existsSync("flags") && readFileSync("flags", "utf8").includes("UNBUILDABLE")) { console.error("打包故意失败"); process.exit(1); }
mkdirSync("packages/web/dist", { recursive: true });
writeFileSync("packages/web/dist/index.html", JSON.parse(readFileSync("package.json", "utf8")).version);
`;

const here = fileURLToPath(new URL(".", import.meta.url));
let origin: string;
let root: string;
let port: number;

function must(result: SpawnSyncReturns<string>): string {
  if (result.status !== 0) throw new Error(`${result.stdout}\n${result.stderr}`);
  return result.stdout.trim();
}
const git = (folder: string, ...args: string[]) => must(spawnSync("git", ["-c", "user.name=test", "-c", "user.email=test@example.com", "-c", "commit.gpgsign=false", ...args], { cwd: folder, encoding: "utf8" }));
const write = (folder: string, file: string, text: string) => {
  mkdirSync(path.dirname(path.join(folder, file)), { recursive: true });
  writeFileSync(path.join(folder, file), text);
};

/** 在来源那里发布一版。 */
function release(version: string, flags = ""): void {
  const info = { name: "fake", version, private: true, type: "module", workspaces: ["packages/part"], scripts: { build: "node build.js", update: "node packages/server/src/update/main.ts", "update:read": "node packages/server/src/update/main.ts --read" } };
  write(origin, "package.json", JSON.stringify(info));
  write(origin, "package-lock.json", JSON.stringify({ name: "fake", version, lockfileVersion: 3, requires: true, packages: { "": { name: "fake", version, workspaces: ["packages/part"] }, "node_modules/part": { resolved: "packages/part", link: true }, "packages/part": { version: "1.0.0" } } }));
  write(origin, "flags", flags);
  git(origin, "add", "-A");
  git(origin, "commit", "-q", "-m", version);
}

const npmCli = process.env["npm_execpath"] ?? "";
const settings = (more: Record<string, string> = {}) => ({ ...process.env, SAGNEX_PORT: String(port), ...more });
const npm = (args: string[], more?: Record<string, string>) => spawnSync(process.execPath, [npmCli, ...args], { cwd: root, encoding: "utf8", env: settings(more) });
const update = (more?: Record<string, string>) => npm(["run", "-s", "update"], more);

const version = () => (JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")) as { version: string }).version;
const built = () => readFileSync(path.join(root, "packages/web/dist/index.html"), "utf8");
const database = () => new DatabaseSync(path.join(root, "data/sagnex.sqlite"));
function stored(): { version: unknown; words: unknown[] } {
  const db = database();
  const found = { version: db.prepare("PRAGMA user_version").get()?.["user_version"], words: db.prepare("SELECT word FROM words").all().map((row) => row["word"]) };
  db.close();
  return found;
}
/** 完全是旧版的样子：代码、打包、安装和数据都没变，也没留下多余的东西。 */
function expectOld(): void {
  expect([version(), built(), readFileSync(path.join(root, "node_modules/mark"), "utf8")]).toEqual(["1.0.0", "1.0.0", "旧"]);
  expect(stored()).toEqual({ version: 1, words: ["我的计划"] });
  expect(readdirSync(root)).not.toContain(".before-update");
  expect(git(root, "status", "--porcelain")).toBe("");
}

beforeEach(() => {
  expect(npmCli, "请用 npm 运行测试").not.toBe("");
  const folder = temporaryFolder();
  [origin, root] = [path.join(folder, "origin"), path.join(folder, "有 空格", "sagnex")];
  port = 20_000 + Math.floor(Math.random() * 20_000);
  mkdirSync(origin);
  git(origin, "init", "-q", "-b", "main");
  write(origin, ".gitignore", "node_modules/\ndist/\n/data/\n");
  write(origin, "packages/server/src/main.ts", PROGRAM);
  write(origin, "build.js", BUILD);
  write(origin, "packages/part/package.json", JSON.stringify({ name: "part", version: "1.0.0", type: "module", exports: "./index.js" }));
  write(origin, "packages/part/index.js", "export {};\n");
  cpSync(here, path.join(origin, "packages/server/src/update"), { recursive: true, filter: (file) => !file.endsWith(".test.ts") });
  release("1.0.0");
  git(folder, "clone", "-q", origin, root);
  for (const args of [["ci"], ["run", "-s", "build"]]) expect(npm(args).status).toBe(0);
  write(root, "node_modules/mark", "旧");
  mkdirSync(path.join(root, "data"));
  const db = database();
  db.exec("CREATE TABLE words (word TEXT); INSERT INTO words VALUES ('我的计划'); PRAGMA user_version = 1");
  db.close();
});

describe("一条命令更新", { timeout: 60_000 }, () => {
  it("部署-23 部署-24 更新到新版，提示启动；已经是最新的什么都不动", () => {
    const latest = update();
    expect([latest.status, latest.stdout]).toEqual([0, expect.stringContaining("已经是最新的：1.0.0")]);
    expectOld();
    release("1.1.0");
    const done = update();
    expect([done.status, done.stderr, done.stdout]).toEqual([0, "", expect.stringMatching(/1\.0\.0（\w+） → 1\.1\.0（\w+）。现在可以启动：npm start/)]);
    expect([version(), built(), existsSync(path.join(root, "node_modules/mark"))]).toEqual(["1.1.0", "1.1.0", false]);
    expect(readdirSync(root)).not.toContain(".before-update");
  });

  it("部署-25 试着启动不碰真的数据", () => {
    release("1.1.0", "UPGRADE");
    expect(update().status).toBe(0);
    expect(stored()).toEqual({ version: 1, words: ["我的计划"] });
  });

  it.each([["打包不了", "UNBUILDABLE", "打包故意失败"], ["启动不了", "UPGRADE BROKEN", "故意坏掉"]])("部署-26 新版%s时，原样退回，说明原因", (_, flags, reason) => {
    release("1.1.0", flags);
    const failed = update();
    expect(failed.status).toBe(1);
    expect(failed.stderr).toContain(reason);
    expect(failed.stderr).toContain("已经退回原来的版本");
    expectOld();
  });

  it("部署-28 读一遍是可选的：选了，读不出来就退回；没选就不读", () => {
    release("1.1.0", "UNREADABLE");
    const failed = npm(["run", "-s", "update:read"]);
    expect([failed.status, failed.stderr]).toEqual([1, expect.stringMatching(/读不出你的全部内容[^]*已经退回原来的版本/)]);
    expectOld();
    expect(update().status).toBe(0);
    release("1.2.0");
    expect(npm(["run", "-s", "update:read"]).stdout).toMatch(/读一遍全部内容[^]*更新好了/);
  });

  it("部署-26 更新到一半断电，下次先退回再更新", () => {
    write(root, ".before-update/before.json", JSON.stringify({ commit: git(root, "rev-parse", "HEAD"), parts: ["node_modules", "packages/web/dist"], service: false }));
    // 断在装新版的时候：旧的安装已经挪走，打包的还没挪。
    cpSync(path.join(root, "node_modules"), path.join(root, ".before-update/node_modules"), { recursive: true, verbatimSymlinks: true });
    write(root, "node_modules/mark", "装到一半");
    release("1.1.0", "UNBUILDABLE");
    git(root, "pull", "-q", "--ff-only");
    const again = update();
    expect(again.stdout).toContain("上次更新没有做完");
    expect(again.status).toBe(1);
    expectOld();
    release("1.2.0");
    expect(update().status).toBe(0);
    expect(built()).toBe("1.2.0");
  });

  it("部署-24 还开着时不更新，先请用户关掉", async () => {
    release("1.1.0");
    const running = spawn(process.execPath, ["packages/server/src/main.ts"], { cwd: root, env: settings({ SAGNEX_DATA_DIR: temporaryFolder() }), stdio: "ignore" });
    onTestFinished(() => void running.kill());
    const closed = new Promise((resolve) => running.once("close", resolve));
    await expect.poll(() => fetch(`http://127.0.0.1:${port}/`).then((res) => res.ok, () => false), { timeout: 10_000 }).toBe(true);
    expect(update().stderr).toContain("还开着");
    expectOld();
    running.kill();
    await closed;
  });

  it("部署-27 文件被改过、在固定的旧版上、各有各的改动时不更新", () => {
    release("1.1.0");
    write(root, "build.js", "// 我改的");
    expect(update().stderr).toMatch(/程序文件被改过[^]*build\.js/);
    expect(readFileSync(path.join(root, "build.js"), "utf8")).toBe("// 我改的");
    git(root, "restore", ".");
    git(root, "checkout", "-q", "--detach");
    expect(update().stderr).toContain("git switch main");
    git(root, "switch", "-q", "main");
    write(root, "mine", "x");
    git(root, "add", "mine");
    git(root, "commit", "-q", "-m", "我的");
    expect(update().stderr).toContain("各有各的改动");
    expectOld();
  });
});

/** 假的 systemctl：记下状态，真的启动和停止程序。 */
const SYSTEMCTL = `#!${process.execPath}
import { spawn } from "node:child_process";
import { existsSync, openSync, readFileSync, rmSync, writeFileSync } from "node:fs";
const [, , , action] = process.argv;
const { FAKE_ROOT: cwd, FAKE_PID: file } = process.env;
const alive = () => { try { process.kill(Number(readFileSync(file, "utf8")), 0); return true; } catch { return false; } };
if (action === "show") console.log("WorkingDirectory=" + cwd + "\\nActiveState=" + (!existsSync(file) ? "inactive" : alive() ? "active" : "failed"));
if (action === "stop" && existsSync(file)) { if (alive()) process.kill(Number(readFileSync(file, "utf8")), "SIGKILL"); rmSync(file); }
if (action === "start") { const child = spawn(process.execPath, ["packages/server/src/main.ts"], { cwd, detached: true, stdio: "ignore" }); writeFileSync(file, String(child.pid)); child.unref(); }
`;

describe.runIf(process.platform === "linux")("自动运行的", { timeout: 60_000 }, () => {
  let env: Record<string, string>;
  const systemctl = (action: string) => must(spawnSync("systemctl", ["--user", action, "sagnex"], { env: settings(env), encoding: "utf8" }));
  const isOpen = () => fetch(`http://127.0.0.1:${port}/`).then((res) => res.ok, () => false);

  beforeEach(async () => {
    const folder = temporaryFolder();
    write(folder, "package.json", '{"type":"module"}');
    write(folder, "systemctl", SYSTEMCTL);
    chmodSync(path.join(folder, "systemctl"), 0o755);
    // 端口只写在设置文件里，和真的部署一样。
    write(folder, "config/sagnex/settings.env", `#SAGNEX_PORT=1\nSAGNEX_PORT="${port}"\n`);
    env = { PATH: `${folder}:${process.env["PATH"]}`, XDG_CONFIG_HOME: path.join(folder, "config"), FAKE_ROOT: root, FAKE_PID: path.join(folder, "pid") };
    systemctl("start");
    onTestFinished(() => void systemctl("stop"));
    await expect.poll(isOpen, { timeout: 10_000 }).toBe(true);
  });

  it("部署-24 自己停止，更新后重新启动，确认能打开", async () => {
    release("1.1.0", "UPGRADE");
    const done = update(env);
    expect([done.status, done.stdout]).toEqual([0, expect.stringContaining("已经重新启动")]);
    expect([built(), await isOpen(), stored()]).toEqual(["1.1.0", true, { version: 2, words: ["我的计划"] }]);
  });

  it.each([["打包不了", "UNBUILDABLE"], ["正式启动时才坏掉，还升级过数据库", "UPGRADE PICKY"]])("部署-26 新版%s时退回，旧版重新启动", async (_, flags) => {
    release("1.1.0", flags);
    const failed = update(env);
    expect([failed.status, failed.stderr]).toEqual([1, expect.stringContaining("已经退回原来的版本")]);
    expect(await isOpen()).toBe(true);
    expectOld();
  });

  it("部署-26 更新到一半被中断，也退回并重新启动", async () => {
    release("1.1.0");
    const child = spawn(process.execPath, ["packages/server/src/update/main.ts"], { cwd: root, env: { ...settings(env), npm_execpath: npmCli }, stdio: ["ignore", "pipe", "pipe"] });
    let said = "";
    child.stdout.on("data", (part: Buffer) => {
      said += part.toString();
      if (said.includes("安装…")) child.kill("SIGHUP");
    });
    const code = await new Promise((resolve) => child.once("close", resolve));
    await wait(0);
    expect([code, await isOpen()]).toEqual([1, true]);
    expectOld();
  });
});
