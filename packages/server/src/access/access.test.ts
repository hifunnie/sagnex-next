import { expect, it } from "vitest";
import { describeAccess, readAccess } from "./index.ts";

const NETWORK = { SAGNEX_LOGIN: "tailscale", SAGNEX_ADDRESS: "https://plan.example.ts.net", SAGNEX_ACCOUNT: "me@example.com" };

it("部署-4：什么都不设置时，只有本机", () => {
  expect(readAccess({})).toMatchObject({ port: 4320, address: null, login: "仅本机" });
});

it("部署-2、部署-5：设置写错或缺少时不能用，并说明缺什么", () => {
  const wrong = (settings: Record<string, string>) => expect(() => readAccess(settings));
  wrong({ SAGNEX_LOGIN: "none" }).toThrow("不认识 SAGNEX_LOGIN");
  wrong({ SAGNEX_LOGIN: "tailscale" }).toThrow("SAGNEX_ADDRESS");
  wrong({ ...NETWORK, SAGNEX_ACCOUNT: " " }).toThrow("SAGNEX_ACCOUNT");
  wrong({ SAGNEX_ADDRESS: NETWORK.SAGNEX_ADDRESS }).toThrow("仅本机");
  for (const address of ["http://plan.example.ts.net", "plan.example.ts.net", "https://plan.example.ts.net/all", "https://me:x@plan.example.ts.net"]) wrong({ ...NETWORK, SAGNEX_ADDRESS: address }).toThrow("https://");
  for (const port of ["", "abc", "70000"]) wrong({ SAGNEX_PORT: port }).toThrow("SAGNEX_PORT");
});

it("部署-14、部署-15：启动后写明地址、登录方式和时区，不写账号；不认识的时区不能用", () => {
  const text = describeAccess(readAccess(NETWORK));
  expect(text).toContain("https://plan.example.ts.net");
  expect(text).toMatch(/登录方式：私人网络，时区：\S+/);
  expect(text).not.toContain("me@");
  expect(() => readAccess({ TZ: "Asia/Nowhere" })).toThrow("时区");
});
