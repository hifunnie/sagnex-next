import { type ChildProcess, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test as base } from "@playwright/test";
import type { Workspace } from "@sagnex/domain";
import { openStorage } from "../packages/server/src/storage/database.ts";
import { readWorkspace, replaceWorkspace } from "../packages/server/src/storage/workspace-store.ts";
import { detailWorkspace, emptyWorkspace, focusWorkspace, NOW } from "./workspace.ts";

const FIRST_PORT = 4340;
const FIRST_OUTSIDE_PORT = 4440;
/** 从私人网络打开的测试用它登录 */
export const ACCOUNT = "me@example.com";

export interface Program {
  url: string;
  /** 从别的设备打开的地址，打开 outside 才有用 */
  outside: URL;
  start: () => Promise<void>;
  stop: () => Promise<void>;
  /** 直接看数据库里存了什么 */
  read: () => Workspace;
  /** 自动备份的文件名 */
  backups: () => string[];
}

const SEEDS = { empty: emptyWorkspace, focus: focusWorkspace, detail: detailWorkspace };

/** 每个测试单独启动一份程序，用自己的临时数据，互不影响。 */
export const test = base.extend<{ program: Program; seed: keyof typeof SEEDS; outside: boolean }>({
  seed: ["focus", { option: true }],
  /** 按私人网络部署 */
  outside: [false, { option: true }],
  program: async ({ page, seed, outside }, use, info) => {
    const folder = mkdtempSync(path.join(tmpdir(), "sagnex-e2e-"));
    const storage = openStorage(folder);
    replaceWorkspace(storage.db, SEEDS[seed]());
    storage.db.close();
    const port = FIRST_PORT + info.parallelIndex;
    const url = `http://127.0.0.1:${port}`;
    const address = new URL(`https://plan.test:${FIRST_OUTSIDE_PORT + info.parallelIndex}`);
    const network = outside ? { SAGNEX_LOGIN: "tailscale", SAGNEX_ADDRESS: address.origin, SAGNEX_ACCOUNT: ACCOUNT } : {};
    let child: ChildProcess | null = null;
    const start = async () => {
      const env = { ...process.env, SAGNEX_PORT: String(port), SAGNEX_DATA_DIR: folder, ...network };
      child = spawn(process.execPath, ["packages/server/src/main.ts"], { env, stdio: ["ignore", "pipe", "inherit"] });
      await once(child.stdout!, "data");
    };
    const stop = async () => {
      if (!child || child.exitCode !== null) return;
      const closed = once(child, "exit");
      child.kill();
      await closed;
    };
    const read = () => {
      const { db } = openStorage(folder);
      try {
        return readWorkspace(db);
      } finally {
        db.close();
      }
    };
    await start();
    // 固定日期，“逾期几天”这样的文字才每次一样。
    await page.clock.setFixedTime(NOW);
    const crashes: string[] = [];
    page.on("pageerror", (error) => crashes.push(error.message));
    await use({ url, outside: address, start, stop, read, backups: () => readdirSync(path.join(folder, "backups")) });
    // 程序停下时，页面会马上再读一次。这时测试改过的回答已经用不着了。
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await stop();
    rmSync(folder, { recursive: true, force: true });
    expect(crashes, "页面里不能有没处理的错误").toEqual([]);
  },
});
