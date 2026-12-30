import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { temporaryFolder } from "../testing.ts";
import { unitText } from "./unit.ts";

const here = (file: string) => fileURLToPath(new URL(file, import.meta.url));
const run = (file: string, env: Record<string, string>) => spawnSync(process.execPath, [here(file)], { env: { PATH: process.env["PATH"], ...env }, encoding: "utf8" });

it("部署-19：意外退出后重启，设置写错不重试；特别的字符写对", () => {
  const text = unitText({ root: "/home/me/100% 计划", node: "/opt/my node/bin/node", settings: "/home/me/.config/sagnex/settings.env" });
  expect(text).toContain("WorkingDirectory=/home/me/100%% 计划\n");
  expect(text).toContain('ExecStart="/opt/my node/bin/node" packages/server/src/main.ts\n');
  expect(text).toMatch(/Restart=on-failure\n[^]*RestartPreventExitStatus=78\n/);
});

it("部署-19：写好自动启动的文件，不覆盖写过的设置，也不自己启用", () => {
  const home = temporaryFolder();
  const [settings, unit] = [path.join(home, "sagnex/settings.env"), path.join(home, "systemd/user/sagnex.service")];
  expect(run("main.ts", { XDG_CONFIG_HOME: home }).stdout).toContain("还没有启用");
  expect(statSync(settings).mode & 0o777).toBe(0o600);
  expect(readFileSync(settings, "utf8").split("\n").filter((line) => line && !line.startsWith("#"))).toEqual([]);
  expect(readFileSync(unit, "utf8")).toContain(process.execPath);
  expect(existsSync(path.join(home, "systemd/user/default.target.wants"))).toBe(false);
  writeFileSync(settings, "TZ=Asia/Taipei\n");
  run("main.ts", { XDG_CONFIG_HOME: home });
  expect(readFileSync(settings, "utf8")).toBe("TZ=Asia/Taipei\n");
});

it("部署-20：数据文件夹只有自己能读写", () => {
  expect(unitText({ root: "/a", node: "/n", settings: "/s" })).toContain("UMask=0077\n");
  expect(unitText({ root: "/a", node: "/n", settings: "/s" })).not.toContain("User=root");
});
