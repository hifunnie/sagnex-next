import { describe, expect, it } from "vitest";
import { createApp } from "./app.ts";

const app = createApp({ port: 4320, webRoot: "不存在的文件夹" });
const ask = (host: string, init: RequestInit = {}) =>
  app.request("/api/health", { ...init, headers: { host, ...(init.headers as Record<string, string>) } });

describe("只接受本机页面的请求", () => {
  it("本机地址可以打开", async () => {
    expect((await ask("127.0.0.1:4320")).status).toBe(200);
  });

  it("别的域名、别的网页都会被拒绝", async () => {
    expect((await ask("example.com")).status).toBe(403);
    expect((await ask("127.0.0.1:4320", { headers: { origin: "http://example.com" } })).status).toBe(403);
    expect((await ask("127.0.0.1:4320", { method: "POST" })).status).toBe(403);
  });
});
