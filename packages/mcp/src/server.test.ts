import { type ChildProcessWithoutNullStreams, spawn } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { agentTools, SKILL, sumOf } from "@sagnex/domain/agent";
import { afterEach, beforeEach, expect, it } from "vitest";
import own from "../package.json" with { type: "json" };
import { toolsText } from "./tools.ts";

const FOLDER = fileURLToPath(new URL("../../../.claude/skills/sagnex", import.meta.url));
/** 没有程序在用的端口 */
const NOBODY = "1";

let home = "";
const closing: (() => unknown)[] = [];
beforeEach(() => {
  home = mkdtempSync(path.join(tmpdir(), "sagnex-mcp-"));
});
afterEach(() => {
  for (const close of closing.splice(0)) close();
  rmSync(home, { recursive: true });
});

interface Reply {
  result?: Record<string, unknown>;
  error?: { code: number };
}

/** 像 agent 那样启动小程序。只带上这几个环境变量，用户目录是临时的。 */
function start(env: Record<string, string> = {}, folder = FOLDER) {
  const child: ChildProcessWithoutNullStreams = spawn("python3", ["-I", "-B", path.join(folder, "scripts/mcp_server.py")], {
    cwd: home,
    env: { PATH: process.env["PATH"] ?? "", HOME: home, SAGNEX_PORT: NOBODY, ...env },
  });
  closing.push(() => child.kill());
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  const say = async (text: string) => {
    child.stdin.write(`${text}\n`);
    return JSON.parse((await lines.next()).value as string) as Reply;
  };
  const ask = (method: string, params: object = {}) => say(JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }));
  const call = async (name: string, given: object = {}) => {
    const { content, isError } = (await ask("tools/call", { name, arguments: given })).result as { content: { text: string }[]; isError: boolean };
    return { ok: !isError, text: content[0]?.text ?? "" };
  };
  /** 它自己主动说的下一句。 */
  const hear = async () => JSON.parse((await lines.next()).value as string) as { method?: string };
  return { say, ask, call, hear };
}

/** 一份只会这样回答的假 Sagnex。 */
async function answering(status: number, body: string) {
  const seen: (string | undefined)[] = [];
  const server = createServer((request, response) => {
    seen.push(request.url, request.headers.origin);
    response.writeHead(status).end(body);
  });
  await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
  closing.push(() => server.close());
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, seen };
}

/** 一份假的新 Sagnex：有自己的工具。改 tag 和 tools 就像它更新过。 */
async function serving(port = 0) {
  const now = { tag: "新的", tools: [{ name: "today", description: "今天", inputSchema: {} }, { name: "fly", description: "飞", inputSchema: {} }] as unknown, asked: 0 };
  const server = createServer(({ url }, response) => {
    response.setHeader("sagnex-skill", SKILL.revision).setHeader("sagnex-tools", encodeURIComponent(now.tag));
    if (url === "/api/agent/tools") now.asked += 1;
    response.end(JSON.stringify(url === "/api/agent/tools" ? { tag: encodeURIComponent(now.tag), instructions: "新的说明", tools: now.tools } : { done: url?.split("/").at(-1) }));
  });
  await new Promise<void>((ready) => server.listen(port, "127.0.0.1", ready));
  closing.push(() => (server.closeAllConnections(), server.close()));
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, port: (server.address() as AddressInfo).port, now };
}
const namesOf = async ({ ask }: ReturnType<typeof start>) => ((await ask("tools/list")).result as { tools: { name: string }[] }).tools.map(({ name }) => name);

const saved = () => path.join(home, ".sagnex/address");

it("接口-24：只拿走这个文件夹，Sagnex 没开时，仍能启动并列出工具", async () => {
  const alone = path.join(home, "换个 位置");
  cpSync(FOLDER, alone, { recursive: true });
  const { ask } = start({}, alone);
  expect((await ask("initialize", { protocolVersion: "2025-06-18" })).result).toMatchObject({ protocolVersion: "2025-06-18", serverInfo: { name: "sagnex", version: own.version }, instructions: expect.stringContaining("Sagnex") as string });
  const { tools } = (await ask("tools/list")).result as { tools: { name: string }[] };
  expect(tools.map(({ name }) => name)).toEqual([...Object.keys(agentTools), "connect"]);
});

it("接口-24：看不懂的内容说明原因，之后照常工作；通知不回答", async () => {
  const { say, ask, call } = start();
  expect((await ask("initialize", { protocolVersion: "1" })).result).toMatchObject({ protocolVersion: "2025-11-25" });
  expect((await say("{")).error?.code).toBe(-32700);
  expect((await say("[]")).error?.code).toBe(-32600);
  expect((await ask("resources/list")).error?.code).toBe(-32601);
  expect((await say('{"jsonrpc":"2.0","method":"notifications/initialized"}\n{"jsonrpc":"2.0","id":2,"method":"ping"}')).result).toEqual({});
  expect(await call("delete_all")).toEqual({ ok: false, text: "没有这个工具：delete_all" });
});

it("接口-25：连得上才记住，重新启动后还在；写错或连不上时不变；local 改回本机", async () => {
  const good = await answering(200, '{"cards":[],"note":null}');
  const other = await answering(200, "<html>");
  const { call } = start();
  expect(await call("connect", { address: `${good.url}/` })).toEqual({ ok: true, text: `连上了，以后都连 ${good.url}。` });
  expect(await start().call("today")).toEqual({ ok: true, text: '{"cards":[]}' });
  for (const address of ["http://plan.example.ts.net", "plan.example.ts.net", "https://a.example/all", "https://me@a.example", "https://a.example:x", "", "http://127.0.0.1:1", other.url]) {
    expect((await call("connect", { address })).ok, address).toBe(false);
    expect(readFileSync(saved(), "utf8")).toBe(`${good.url}\n`);
  }
  expect((await call("connect", { address: "local" })).text).toContain("http://127.0.0.1:1");
  expect(existsSync(saved())).toBe(false);
});

it("接口-26：启动时设的地址优先，这时不改记住的；平时用记住的", async () => {
  const first = await answering(200, '"记住的"');
  const second = await answering(200, '"启动时设的"');
  await start().call("connect", { address: first.url });
  const given = start({ SAGNEX_URL: second.url });
  expect((await given.call("today")).text).toBe('"启动时设的"');
  expect((await given.call("connect", { address: second.url })).text).toContain("SAGNEX_URL");
  expect((await start().call("today")).text).toBe('"记住的"');
});

it("接口-27：清单、skill、小程序放在一起，版本和工具跟 Sagnex 一致，不写地址", () => {
  const read = (file: string) => readFileSync(path.join(FOLDER, file), "utf8");
  expect(read("scripts/tools.json"), "改过以后要运行 npm run tools").toBe(toolsText());
  const list = read("skill-bundle.toml");
  const value = (key: string) => Array.from(list.matchAll(new RegExp(`^${key} = "(.*)"$`, "gm")), (match) => match[1]);
  expect(read("SKILL.md")).toMatch(/^---\nname: sagnex\n/);
  expect(value("name")).toEqual(["sagnex", "sagnex", "sagnex"]);
  expect(value("version")).toEqual([own.version]);
  expect(Object.keys(agentTools)).toContain(value("smoke_expect_tool")[0]);
  expect(list).not.toMatch(/https?:|SAGNEX_/);
});

it("部署-16：不写时连本机；写了就连那里，不是本机的必须加密", async () => {
  expect((await start().call("today")).text).toMatch(/127\.0\.0\.1:1）.*npm start/);
  expect((await start({ SAGNEX_URL: "http://plan.example.ts.net" }).call("today")).text).toMatch(/SAGNEX_URL.*https:\/\//);
});

it("部署-17：和页面走同一个入口，带上自己的来源；一次连接用同一个编号", async () => {
  const { url, seen } = await answering(200, '{"cards":[]}');
  const { call } = start({ SAGNEX_URL: url });
  await call("today");
  await call("today");
  expect(seen).toEqual([expect.stringMatching(/^\/api\/agent\/[\w-]{36}\/today$/), url, seen[0], url]);
});

it("部署-18：不能进来时原样说明；连不上时说明连哪里、该检查什么", async () => {
  const refused = await answering(401, '{"error":"没有认出你的账号。"}');
  expect(await start({ SAGNEX_URL: refused.url }).call("today")).toEqual({ ok: false, text: "没有认出你的账号。" });
  const behind = await answering(502, "");
  expect((await start({ SAGNEX_URL: behind.url }).call("today")).text).toContain("没有在运行");
  expect((await start({ SAGNEX_URL: "https://127.0.0.1:1" }).call("today")).text).toMatch(/连不上 https:\/\/127\.0\.0\.1:1.*Tailscale/);
  const old = await answering(404, '{"error":"NOT_FOUND"}');
  expect((await start({ SAGNEX_URL: old.url }).call("today")).text).toContain("版本太旧");
});

it("接口-28：工具和说明以服务器为准，connect 一直在；服务器中途更新，下一次调用后换成新的", async () => {
  const { url, now } = await serving();
  const agent = start({ SAGNEX_URL: url });
  expect((await agent.ask("initialize")).result).toMatchObject({ instructions: "新的说明", capabilities: { tools: { listChanged: true } } });
  expect(await namesOf(agent)).toEqual(["today", "fly", "connect"]);
  expect(await agent.call("fly")).toEqual({ ok: true, text: '{"done":"fly"}' });
  expect(now.asked).toBe(1);
  Object.assign(now, { tag: "更新", tools: [{ name: "swim", description: "游", inputSchema: {} }] });
  await agent.call("fly");
  expect(await agent.hear()).toMatchObject({ method: "notifications/tools/list_changed" });
  expect(await namesOf(agent)).toEqual(["swim", "connect"]);
});

it("接口-28：启动时问不到，用自带的；后来连上了再换成服务器的", async () => {
  const probe = await serving();
  closing.pop()?.();
  const agent = start({ SAGNEX_PORT: String(probe.port) });
  await agent.ask("initialize");
  expect(await namesOf(agent)).toEqual([...Object.keys(agentTools), "connect"]);
  await serving(probe.port);
  expect((await agent.call("today")).ok).toBe(true);
  expect((await agent.hear()).method).toContain("list_changed");
  expect(await namesOf(agent)).toEqual(["today", "fly", "connect"]);
});

it("接口-28：服务器没有这个接口，或给的看不懂，都用自带的", async () => {
  const strange = await serving();
  for (const tools of [[], [{ name: "x" }], "x"]) {
    strange.now.tools = tools;
    const agent = start({ SAGNEX_URL: strange.url });
    await agent.ask("initialize");
    expect(await namesOf(agent)).toEqual([...Object.keys(agentTools), "connect"]);
  }
  const old = start({ SAGNEX_URL: (await answering(404, '{"error":"NOT_FOUND"}')).url });
  await old.ask("initialize");
  expect(await namesOf(old)).toContain("today");
});

it("接口-29：服务器旧了，做完后另外提醒一次；一样新的不提醒", async () => {
  const texts = async (agent: ReturnType<typeof start>) => ((await agent.ask("tools/call", { name: "today", arguments: {} })).result as { content: { text: string }[] }).content.map(({ text }) => text);
  const old = start({ SAGNEX_URL: (await answering(200, '{"cards":[]}')).url });
  expect(await texts(old)).toEqual(['{"cards":[]}', expect.stringContaining("npm run update")]);
  expect(await texts(old)).toHaveLength(1);
  expect(await texts(start({ SAGNEX_URL: (await serving()).url }))).toHaveLength(1);
});

it("接口-29：改了 SKILL.md 或小程序，要决定版次加不加一", () => {
  const text = ["SKILL.md", "scripts/mcp_server.py"].map((file) => readFileSync(path.join(FOLDER, file), "utf8")).join("");
  const sum = sumOf(text.replaceAll("\r\n", "\n"));
  expect(SKILL.sum, `SKILL.md 或小程序变了。会影响使用的，把 domain/agent/spec.ts 里的 revision 加一；然后把 sum 写成 ${sum}，再运行 npm run tools`).toBe(sum);
});
