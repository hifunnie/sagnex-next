import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, expect, it } from "vitest";
import { askSagnex, homeOf } from "./sagnex.ts";

let close = () => undefined as unknown;
afterEach(() => close());

/** 一份只会这样回答的假 Sagnex。 */
async function answering(status: number, body: string) {
  const seen: (string | undefined)[] = [];
  const server = createServer((request, response) => {
    seen.push(request.url, request.headers.origin);
    response.writeHead(status).end(body);
  });
  await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
  close = () => server.close();
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, seen };
}

it("部署-16：不写时连本机；写了就连那里，不是本机的必须加密", async () => {
  expect(homeOf({})).toEqual({ home: "http://127.0.0.1:4320", local: true });
  expect(homeOf({ SAGNEX_PORT: "4400" }).home).toBe("http://127.0.0.1:4400");
  expect(homeOf({ SAGNEX_URL: "https://plan.example.ts.net" })).toEqual({ home: "https://plan.example.ts.net", local: false });
  for (const SAGNEX_URL of ["http://plan.example.ts.net", "plan.example.ts.net", "https://plan.example.ts.net/all"]) expect(() => homeOf({ SAGNEX_URL })).toThrow("https://");
  expect(await askSagnex("today", {}, { SAGNEX_URL: "http://plan.example.ts.net" })).toMatchObject({ ok: false, text: expect.stringContaining("SAGNEX_URL") as string });
});

it("部署-17：和页面走同一个入口，带上自己的来源", async () => {
  const { url, seen } = await answering(200, '{"cards":[]}');
  expect(await askSagnex("today", {}, { SAGNEX_URL: url })).toEqual({ ok: true, text: '{"cards":[]}' });
  expect(seen).toEqual([expect.stringMatching(/^\/api\/agent\/[\w-]+\/today$/), url]);
});

it("部署-18：不能进来时原样说明；连不上时说明连哪里、该检查什么", async () => {
  const refused = await answering(401, '{"error":"没有认出你的账号。"}');
  expect(await askSagnex("today", {}, { SAGNEX_URL: refused.url })).toEqual({ ok: false, text: "没有认出你的账号。" });
  close();
  const behind = await answering(502, "");
  expect((await askSagnex("today", {}, { SAGNEX_URL: behind.url })).text).toContain("没有在运行");
  expect((await askSagnex("today", {}, { SAGNEX_URL: "https://127.0.0.1:1" })).text).toMatch(/连不上 https:\/\/127\.0\.0\.1:1.*Tailscale/);
});
