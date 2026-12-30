import { mkdtempSync, rmSync } from "node:fs";
import { connect } from "node:net";
import { networkInterfaces, tmpdir } from "node:os";
import path from "node:path";
import { devices, expect, type Page } from "@playwright/test";
import { openNetwork, type Network } from "./network.ts";
import { ACCOUNT, test as base } from "./program.ts";
import { NOW } from "./workspace.ts";

const test = base.extend<{ network: Network }>({
  network: async ({ program }, use) => {
    const folder = mkdtempSync(path.join(tmpdir(), "sagnex-network-"));
    const network = await openNetwork(program.outside, program.url, folder);
    network.account = ACCOUNT;
    await use(network);
    network.close();
    rmSync(folder, { recursive: true, force: true });
  },
});
// 一台手机，从私人网络的地址打开。
const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = devices["Pixel 7"];
test.use({ viewport, userAgent, deviceScaleFactor, isMobile, hasTouch, outside: true, ignoreHTTPSErrors: true, launchOptions: { args: ["--host-resolver-rules=MAP plan.test 127.0.0.1"] } });

const refusal = (page: Page) => page.getByRole("heading", { name: "打不开 Sagnex" });
const heading = (page: Page) => page.getByRole("heading", { name: "正在进行" });
const addNote = (page: Page, url: string, content: string) =>
  page.request.post(`${url}/api/commands/add-note`, { data: { id: content, targetType: "card", targetId: "trip", content }, headers: { origin: url } });

test("部署-1 只监听本机，局域网里直接连不上", async ({ program }) => {
  const reach = (host: string) =>
    new Promise<boolean>((done) => {
      const socket = connect(Number(new URL(program.url).port), host);
      socket.once("connect", () => done(true)).once("error", () => done(false));
      socket.once("close", () => socket.destroy()).once("connect", () => socket.end());
    });
  const others = Object.values(networkInterfaces()).flatMap((all) => (all ?? []).filter(({ internal, family }) => !internal && family === "IPv4").map(({ address }) => address));
  expect(await reach("127.0.0.1")).toBe(true);
  for (const address of others) expect(await reach(address), address).toBe(false);
});

test("部署-3 部署-11 部署-21 从手机打开，能写备注；电脑上改了，手机跟着变", async ({ page, program, network }) => {
  expect(network.account).toBe(ACCOUNT);
  await page.goto(program.outside.origin);
  await expect(heading(page)).toBeVisible();
  const before = program.read().notes.length;
  await page.getByRole("button", { name: /备注/ }).first().tap();
  const write = page.getByRole("button", { name: "写备注" });
  if (await write.isVisible()) await write.tap();
  const field = page.getByPlaceholder("随手记一句");
  await expect(field).toHaveAttribute("placeholder", "随手记一句");
  await field.fill("手机上写的");
  await page.getByRole("button", { name: "保存", exact: true }).tap();
  await expect.poll(() => program.read().notes.length).toBe(before + 1);
  await page.goto(`${program.outside.origin}/cards/trip`);
  await expect(page.getByRole("heading", { name: "春节去云南" })).toBeVisible();
  await expect(page.getByText(/^备注 \d+$/)).toHaveCount(0);
  expect((await addNote(page, program.url, "电脑上写的")).status()).toBe(200);
  await expect(page.getByText("备注 1", { exact: true })).toBeVisible();
});

test("部署-7 部署-12 别的账号打不开；开着时失去资格，马上不再显示内容，恢复后自己回来", async ({ page, program, network }) => {
  network.account = null;
  await page.goto(program.outside.origin);
  await expect(refusal(page)).toBeVisible();
  await expect(page.getByText("没有认出你的账号")).toBeVisible();
  network.account = ACCOUNT;
  await page.reload();
  await expect(heading(page)).toBeVisible();
  network.account = "other@example.com";
  await program.stop();
  await program.start();
  await expect(refusal(page)).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText("不是你设置的账号")).toBeVisible();
  await expect(heading(page)).toHaveCount(0);
  network.account = ACCOUNT;
  await expect(heading(page)).toBeVisible({ timeout: 10_000 });
});

test("部署-22 程序重新启动、手机锁屏很久以后，自己重新连上，读到最新内容", async ({ page, program, network }) => {
  expect(network.account).toBe(ACCOUNT);
  await page.goto(program.outside.origin);
  await expect(heading(page)).toBeVisible();
  await program.stop();
  await expect(page.getByText("连不上服务")).toBeVisible();
  await program.start();
  await expect(page.getByText("连不上服务")).toHaveCount(0, { timeout: 10_000 });

  const connecting = page.waitForRequest((request) => request.url().endsWith("/api/changes"));
  await page.clock.setFixedTime(new Date(new Date(NOW).getTime() + 60_000));
  await connecting;
});

test("部署-21 过去-9 触屏上任务右边的“+”一直看得到；“过去”用两个手指缩放", async ({ page, program, network }) => {
  expect(network.account).toBe(ACCOUNT);
  await page.goto(`${program.outside.origin}/cards/trip`);
  const plus = page.getByRole("button", { name: "接着做什么" }).first();
  await expect(plus).toBeVisible();
  expect(await plus.evaluate((el) => getComputedStyle(el.parentElement!).opacity)).toBe("1");

  await page.goto(`${program.outside.origin}/past`);
  const canvas = page.locator("canvas").first();
  const box = (await canvas.boundingBox())!;
  const zoom = () => page.evaluate(() => Number(/scale\(([\d.]+)\)/.exec(document.querySelector<HTMLElement>('[style*="scale("]')!.style.transform)![1]));
  await expect.poll(zoom).toBeGreaterThan(0);
  const before = await zoom();
  const client = await page.context().newCDPSession(page);
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  const fingers = (apart: number) => [{ x: x - apart, y, id: 0 }, { x: x + apart, y, id: 1 }];
  await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: fingers(120) });
  for (const apart of [100, 80, 60]) await client.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: fingers(apart) });
  await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  expect(await zoom()).toBeCloseTo(before / 2, 1);
});
