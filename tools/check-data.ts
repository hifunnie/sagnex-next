import { execFile, execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { accept } from "../packages/server/src/compat/accept.ts";
import { versionsToTry } from "../packages/server/src/compat/versions.ts";

/**
 * 让以前的版本造出数据，交给现在的代码验收（docs/08 部署-29 到 部署-31）。
 * 不写时自己挑版本，编号用 1、2、3 和一个随机的：npm run check-data
 * 重现某一次：npm run check-data v1.7.1 12345
 */
const ROOT = path.resolve(import.meta.dirname, "..");
const MAKER = "packages/server/src/compat";
/** 这几个文件一样，数据的写法就一样。 */
const FORMAT = ["packages/server/src/storage/migrations.ts", "packages/server/src/backup/backup-file.ts", ...["workspace", "settings", "filter", "tag", "task"].map((name) => `packages/domain/src/model/${name}.ts`)];
const MOST_SEED = 1_000_000;

const git = (...args: string[]) => execFileSync("git", args, { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const run = promisify(execFile);
const given = process.argv.slice(2);

const tags = git("tag", "--list", "v*", "--sort=-version:refname").split("\n").filter(Boolean);
if (tags.length === 0) throw new Error("没有取到以前的版本。先运行 git fetch --tags。");
const named = given.filter((word) => word.startsWith("v"));
const versions = named.length > 0 ? named : versionsToTry(tags, (tag) => git("rev-parse", ...FORMAT.map((file) => `${tag}:${file}`)));
const seeds = given.filter((word) => /^\d+$/.test(word)).map(Number);
if (seeds.length === 0) seeds.push(1, 2, 3, Math.floor(Math.random() * MOST_SEED));

const hasMaker = (tag: string) => git("ls-tree", "--name-only", tag, `${MAKER}/make.ts`) !== "";
/** 最早带着造数据工具的那一版。都没有时为 undefined，就用现在的。 */
const lender = tags.toReversed().find(hasMaker);

const work = mkdtempSync(path.join(tmpdir(), "sagnex-data-"));
async function takeOut(tag: string, folder: string, ...files: string[]): Promise<void> {
  mkdirSync(folder, { recursive: true });
  // 在文件夹里面解开，Windows 上就不用写带盘符的地址。
  await run("git", ["archive", "--format=tar", "-o", path.join(folder, "old.tar"), tag, ...files], { cwd: ROOT });
  await run("tar", ["-xf", "old.tar"], { cwd: folder });
}

/** 取出旧版，装好它自己的依赖；没有造数据的工具就借一份。 */
async function prepare(tag: string): Promise<string> {
  const old = path.join(work, tag);
  await takeOut(tag, old, "package.json", "package-lock.json", "packages");
  await run(process.execPath, [process.env["npm_execpath"] ?? "", "ci", "--omit=dev", "--ignore-scripts", "--prefer-offline", "--no-audit", "--no-fund"], { cwd: old });
  if (existsSync(path.join(old, MAKER))) return old;
  if (lender) await takeOut(lender, old, MAKER);
  else cpSync(path.join(ROOT, MAKER), path.join(old, MAKER), { recursive: true });
  return old;
}

async function tryVersion(tag: string): Promise<boolean> {
  const old = await prepare(tag);
  let fine = true;
  for (const seed of seeds) {
    const folder = path.join(work, `${tag}-${seed}`);
    mkdirSync(folder);
    try {
      await run(process.execPath, [path.join(old, MAKER, "make.ts"), folder, String(seed)], { cwd: old });
      console.log(`通过  ${tag} 编号 ${seed}，接着又做了 ${accept(folder, seed)} 步`);
    } catch (error) {
      fine = false;
      console.error(`没通过  ${tag} 编号 ${seed}\n${error instanceof Error ? error.message : String(error)}\n重现：npm run check-data ${tag} ${seed}`);
    }
  }
  return fine;
}

try {
  const results = await Promise.all(versions.map(tryVersion));
  if (results.includes(false)) process.exitCode = 1;
} finally {
  rmSync(work, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
}
