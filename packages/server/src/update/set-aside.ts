import { existsSync, globSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { rename } from "node:fs/promises";
import path from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { git } from "./run.ts";

/** 更新时，旧版的文件先挪到这里。里面的 node_modules 和 dist 本来就不归 Git 管。 */
const FOLDER = ".before-update";
const OWNER_ONLY_FOLDER = 0o700;
const TRIES = 20;
const PAUSE_MS = 250;

/** 更新之前是什么样，照着它退回。 */
export interface Before {
  commit: string;
  /** 挪走了哪些，用 / 分隔 */
  parts: string[];
  /** 原来是不是自动运行的 */
  service: boolean;
}

const asideOf = (root: string) => path.join(root, FOLDER);
const recordOf = (root: string) => path.join(asideOf(root), "before.json");
/** 更新前数据库的副本。 */
export const savedDatabase = (root: string) => path.join(asideOf(root), "sagnex.sqlite");

const nested = (root: string) => globSync("packages/*/node_modules", { cwd: root }).map((part) => part.replaceAll("\\", "/"));
const remove = (file: string) => rmSync(file, { recursive: true, force: true, maxRetries: TRIES, retryDelay: PAUSE_MS });

/** Windows 上，杀毒软件等可能正好在看这个文件夹，等一下再试。 */
async function move(from: string, to: string): Promise<void> {
  mkdirSync(path.dirname(to), { recursive: true });
  for (let left = TRIES; ; left -= 1) {
    try {
      return await rename(from, to);
    } catch (error) {
      if (left === 0 || !["EPERM", "EBUSY", "EACCES"].includes((error as NodeJS.ErrnoException).code ?? "")) throw error;
      await wait(PAUSE_MS);
    }
  }
}

/** 上次没做完就断了的更新。没有时为 null。 */
export const interrupted = (root: string): Before | null => (existsSync(recordOf(root)) ? (JSON.parse(readFileSync(recordOf(root), "utf8")) as Before) : null);

/** 先记下现在的样子，再挪东西，这样断在哪里都能退回。 */
export function remember(root: string, commit: string, service: boolean): Before {
  const parts = ["node_modules", "packages/web/dist", ...nested(root)].filter((part) => existsSync(path.join(root, part)));
  const before = { commit, parts, service };
  remove(asideOf(root));
  mkdirSync(asideOf(root), { mode: OWNER_ONLY_FOLDER });
  writeFileSync(recordOf(root), JSON.stringify(before));
  return before;
}

export async function setAside(root: string, { parts }: Before): Promise<void> {
  for (const part of parts) await move(path.join(root, part), path.join(asideOf(root), part));
}

/** 新版已经能启动，之后再断电也不用退回。 */
export const settle = (root: string) => remove(recordOf(root));

export const forget = (root: string) => remove(asideOf(root));

/** 原样放回旧版。还没挪走的不动，所以做到一半断了也能再来一次。 */
export async function putBack(root: string, { commit, parts }: Before): Promise<void> {
  git(root, "退回旧版的代码", "reset", "--keep", commit);
  for (const part of nested(root)) if (!parts.includes(part)) remove(path.join(root, part));
  for (const part of parts) {
    const kept = path.join(asideOf(root), part);
    if (!existsSync(kept)) continue;
    remove(path.join(root, part));
    await move(kept, path.join(root, part));
  }
  forget(root);
}
