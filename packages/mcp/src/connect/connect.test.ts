import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { agentTools } from "@sagnex/domain/agent";
import { afterEach, beforeEach, expect, it } from "vitest";
import own from "../../package.json" with { type: "json" };
import { launcherText } from "./launcher.ts";

const here = (file: string) => fileURLToPath(new URL(file, import.meta.url));
const HELLO = [
  { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "test", version: "1" } } },
  { jsonrpc: "2.0", method: "notifications/initialized", params: {} },
  { jsonrpc: "2.0", id: 2, method: "tools/list", params: {} },
];

let home = "";
let command = "";
beforeEach(() => {
  home = mkdtempSync(path.join(tmpdir(), "sagnex-connect-"));
  command = path.join(home, ".local/bin/sagnex-mcp");
});
afterEach(() => rmSync(home, { recursive: true }));

const connect = (...args: string[]) => spawnSync(process.execPath, [here("main.ts"), ...args], { env: { HOME: home, PATH: "/usr/bin:/bin" }, encoding: "utf8" });
const written = () => readFileSync(command, "utf8");

it("接口-24：从别的文件夹启动，找不到 node，Sagnex 也没开时，仍能列出工具", () => {
  expect(connect().stdout).toMatch(/写好了.*\n连哪里：http:\/\/127\.0\.0\.1:4320\n还差一步：PATH/);
  const { stdout } = spawnSync(command, { cwd: home, env: { HOME: home, PATH: "/usr/bin:/bin" }, input: HELLO.map((line) => `${JSON.stringify(line)}\n`).join(""), encoding: "utf8" });
  const listed = JSON.parse(stdout.trim().split("\n").at(-1) ?? "") as { result: { tools: { name: string }[] } };
  expect(listed.result.tools.map(({ name }) => name)).toEqual(Object.keys(agentTools));
});

it("接口-25：记住连哪里，不写时保留，local 改回本机，写错时不改动", () => {
  const url = "https://plan.example.ts.net";
  expect(connect(url).stdout).toContain(`连哪里：${url}\n`);
  const first = written();
  expect(connect().stdout).toContain(`连哪里：${url}\n`);
  expect(connect("http://plan.example.ts.net").stderr).toContain("地址写得不对");
  expect(written()).toBe(first);
  connect("local");
  expect(written()).not.toContain("SAGNEX_URL");
});

it("接口-25：启动时另外设的地址优先；位置里有空格和引号也写对", () => {
  const program = path.join(home, "it's 计划.cjs");
  writeFileSync(program, "console.log(process.env.SAGNEX_URL)");
  const shown = (env: Record<string, string>) => spawnSync("/bin/sh", ["-c", launcherText({ node: process.execPath, program, url: "https://a.example" })], { env, encoding: "utf8" }).stdout;
  expect(shown({})).toBe("https://a.example\n");
  expect(shown({ SAGNEX_URL: "https://b.example" })).toBe("https://b.example\n");
});

it("接口-26：同名的别的程序不覆盖", () => {
  mkdirSync(path.dirname(command), { recursive: true });
  writeFileSync(command, "#!/bin/sh\necho other\n");
  chmodSync(command, 0o755);
  expect(connect()).toMatchObject({ status: 1, stderr: expect.stringContaining(command) as string });
  expect(written()).toContain("echo other");
});

it("接口-27：清单和 skill 放在一起，版本一致，不写地址，用到的工具真的有", () => {
  const folder = "../../../../.claude/skills/sagnex/";
  const list = readFileSync(here(`${folder}skill-bundle.toml`), "utf8");
  const value = (key: string) => Array.from(list.matchAll(new RegExp(`^${key} = "(.*)"$`, "gm")), (match) => match[1]);
  expect(readFileSync(here(`${folder}SKILL.md`), "utf8")).toMatch(/^---\nname: sagnex\n/);
  expect(value("name")).toEqual(["sagnex", "sagnex", "sagnex"]);
  expect(value("path")).toEqual(["."]);
  expect(value("version")).toEqual([own.version]);
  expect(value("command")).toEqual([path.basename(command)]);
  expect(Object.keys(agentTools)).toContain(value("smoke_expect_tool")[0]);
  expect(list).not.toMatch(/https?:|SAGNEX_/);
});
