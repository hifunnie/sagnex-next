import { EventEmitter } from "node:events";
import { expect, it, vi } from "vitest";
import { type Access, readAccess } from "../access/index.ts";
import { BackupKeeper } from "../backup/keeper.ts";
import { openServiceStore } from "../backup/service-store.ts";
import { openStorage } from "../storage/database.ts";
import { temporaryFolder, testLogs } from "../testing.ts";
import { createApp } from "./app.ts";

const ADDRESS = "https://plan.example.ts.net";
const NETWORK = readAccess({ SAGNEX_LOGIN: "tailscale", SAGNEX_ADDRESS: ADDRESS, SAGNEX_ACCOUNT: "me@example.com" });
const OUTSIDE = { host: "plan.example.ts.net", "x-forwarded-for": "100.64.0.2" };
const ME = { ...OUTSIDE, "tailscale-user-login": "me@example.com" };
const HERE = { host: "127.0.0.1:4320" };

function start(access: Access = NETWORK) {
  const folder = temporaryFolder();
  const storage = openStorage(folder);
  const keeper = new BackupKeeper({ store: openServiceStore(folder), dataFolder: folder, makeBackup: () => "{}", onChange: () => undefined });
  const app = createApp({ storage, keeper, changes: new EventEmitter(), access, logs: testLogs(), webRoot: "./不存在" });
  const status = async (headers: Record<string, string>, path = "/api/workspace", method = "GET") => (await app.request(path, { method, headers })).status;
  return { app, status };
}
const write = (headers: Record<string, string>) => ({ ...headers, "content-type": "application/json" });

it("部署-3：没有登录时，除了“是否在运行”，每个接口都进不去", async () => {
  const { app, status } = start();
  const paths = app.routes.filter(({ method, path }) => method !== "ALL" && path.startsWith("/api/")).map(({ method, path }) => ({ method, path: path.replaceAll(/:\w+/g, "x") }));
  expect(paths.length).toBeGreaterThan(15);
  for (const { method, path } of paths) {
    expect([path, await status(write({ ...OUTSIDE, origin: ADDRESS }), path, method)]).toEqual([path, path === "/api/health" ? 200 : 401]);
  }
  for (const path of ["/", "/all", "/assets/index.js", "/api/health/", "/api/nothing"]) expect([path, await status(OUTSIDE, path)]).toEqual([path, 401]);
});

it("部署-11、部署-13：自己的账号和本机能进来，别的账号不能", async () => {
  const { status } = start();
  expect(await status(ME)).toBe(200);
  expect(await status(HERE)).toBe(200);
  expect(await status({ ...ME, "tailscale-user-login": "other@example.com" })).toBe(401);
});

it("部署-12：误开成对公网开放时，没有账号，仍然进不来", async () => {
  expect(await start().status(OUTSIDE)).toBe(401);
});

it("部署-10：经过转发的不算本机，即使写的是本机地址", async () => {
  const [network, local] = [start(), start(readAccess({}))];
  for (const mark of ["forwarded", "via", "x-forwarded-for", "x-real-ip"]) {
    expect(await network.status({ ...HERE, [mark]: "1" })).toBe(401);
    expect(await local.status({ ...HERE, [mark]: "1" })).toBe(401);
  }
  expect(await network.status({ ...HERE, "x-forwarded-for": "1", "tailscale-user-login": "me@example.com" })).toBe(200);
});

it("部署-2：只接受本机和设置的地址；写入只能是同一个地址的页面发的", async () => {
  const { status } = start();
  expect(await status({ ...ME, host: "other.example.ts.net" })).toBe(403);
  expect(await start(readAccess({})).status(ME)).toBe(403);
  const send = (headers: Record<string, string>) => status(write(headers), "/api/nothing", "POST");
  expect(await send({ ...ME, origin: ADDRESS })).toBe(404);
  expect(await send({ ...ME, host: HERE.host, origin: ADDRESS })).toBe(404);
  expect(await send({ ...HERE, origin: "http://127.0.0.1:4320" })).toBe(404);
  expect(await send({ ...ME, origin: "http://127.0.0.1:4320" })).toBe(403);
  expect(await send({ ...HERE, origin: ADDRESS })).toBe(403);
  expect(await send(ME)).toBe(403);
});

it("部署-8：登录方式不能从界面改，导出的内容里也没有", async () => {
  const { app } = start();
  const headers = write({ ...ME, origin: ADDRESS });
  await app.request("/api/commands/change-settings", { method: "POST", headers, body: JSON.stringify({ dueDays: 7, login: "local", account: "other@example.com" }) });
  for (const path of ["/api/backup", "/api/workspace", "/api/backup/services"]) expect(await (await app.request(path, { headers: ME })).text()).not.toMatch(/example\.com|tailscale/);
  expect((await app.request("/api/workspace", { headers: { ...ME, "tailscale-user-login": "other@example.com" } })).status).toBe(401);
});

it("部署-6：登录方式出错时，不能进来", async () => {
  const broken = start({ ...NETWORK, check: () => Promise.reject(new Error("坏了")) });
  const log = vi.spyOn(console, "error").mockReturnValue();
  expect(await broken.status(ME)).toBe(401);
  expect(log).toHaveBeenCalledOnce();
  expect(log.mock.calls[0]?.[0]).toContain("出错（login）");
});

it("部署-7：不能进来时，页面写明原因，不含任何内容", async () => {
  const { app } = start();
  const page = await app.request("/", { headers: OUTSIDE });
  expect(page.headers.get("content-type")).toContain("text/html");
  expect(page.headers.get("cache-control")).toBe("no-store");
  expect(await page.text()).toContain("没有认出你的账号");
  const answer = await app.request("/api/workspace", { headers: OUTSIDE });
  expect(await answer.json()).toEqual({ error: expect.stringContaining("没有认出你的账号") as string });
});
