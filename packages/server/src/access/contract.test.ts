import { describe, expect, it } from "vitest";
import { LOGIN_METHODS } from "./index.ts";
import type { Visit } from "./login.ts";

const SETTINGS = { address: new URL("https://plan.example.ts.net"), account: "me@example.com" };
const visit = (local: boolean, headers: Record<string, string> = {}): Visit => ({ local, header: (name) => headers[name] });

/** 每种登录方式：要什么设置，谁该进，谁不该进。 */
const CASES = {
  local: { settings: { address: null, account: null }, welcome: [visit(true)], refused: [visit(false), visit(false, { "tailscale-user-login": "me@example.com" })] },
  tailscale: {
    settings: SETTINGS,
    welcome: [visit(true), visit(false, { "tailscale-user-login": "Me@example.com" })],
    refused: [visit(false), visit(false, { "tailscale-user-login": "" }), visit(false, { "tailscale-user-login": "me@example.com.evil" }), visit(false, { "tailscale-user-name": "me@example.com" })],
  },
};

it("部署-9：每种登录方式都在这里核对过", () => {
  expect(LOGIN_METHODS.map(({ id }) => id)).toEqual(Object.keys(CASES));
});

describe.each(Object.entries(CASES))("%s", (id, { settings, welcome, refused }) => {
  const check = LOGIN_METHODS.find((method) => method.id === id)!.open(settings);
  it("部署-9、部署-10、部署-11、部署-13：该进的能进，不该进的写明原因", async () => {
    for (const one of welcome) expect(await check(one)).toEqual({ ok: true });
    for (const one of refused) expect(await check(one)).toEqual({ ok: false, reason: expect.stringMatching(/。$/) as string });
  });
});
