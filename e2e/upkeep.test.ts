import { expect, type Page } from "@playwright/test";
import type { Workspace } from "@sagnex/domain";
import { many } from "../tools/smooth/many.ts";
import { button, open, part, task } from "./card-page.ts";
import { test } from "./program.ts";

test.use({ seed: "detail" });

/** 改掉页面读到的数据，数据库不变。 */
const reading = (page: Page, change: (ws: Workspace) => object) =>
  page.route("**/api/workspace", async (route) => {
    const response = await route.fetch();
    const data = (await response.json()) as { workspace: Workspace };
    await route.fulfill({ response, json: { ...data, workspace: change(data.workspace) } });
  });

test("补-9 页面画不出来时说明情况，可以回到聚焦", async ({ page, program }) => {
  await reading(page, (ws) => ({ ...ws, cards: [null] }));
  await page.goto(`${program.url}/all`);
  await expect(page.getByRole("heading", { name: "这一页出错了" })).toBeVisible();
  await page.unroute("**/api/workspace");
  await button(page, "回到聚焦").click();
  await expect(page.getByRole("heading", { name: "正在进行" })).toBeVisible();
});

/** 第一次连接时，让页面以为程序刚更新过。 */
async function updateOnce(page: Page) {
  let told = false;
  await page.route("**/api/changes", (route) => {
    if (told) return route.continue();
    told = true;
    return route.fulfill({ contentType: "text/event-stream", body: "retry: 1200\n\nevent: heartbeat\ndata: 旧的\n\n" });
  });
}

test("补-10 程序更新后，旧页面自动重新打开", async ({ page, program }) => {
  await updateOnce(page);
  await page.goto(`${program.url}/all`);
  await page.evaluate(() => Object.assign(window, { old: true }));
  await expect.poll(() => page.evaluate(() => "old" in window).catch(() => true)).toBe(false);
  await expect(page).toHaveURL(/\/all$/);
});

test("补-10 有没保存的内容时，等保存或取消以后再重新打开", async ({ page, program }) => {
  let late: () => void = () => undefined;
  const wait = new Promise<void>((done) => (late = done));
  let times = 0;
  await page.route("**/api/changes", async (route) => {
    times += 1;
    if (times === 1) return route.fulfill({ contentType: "text/event-stream", body: "retry: 100\n\nevent: heartbeat\ndata: 旧的\n\n" });
    if (times === 2) await wait;
    return route.continue();
  });
  await open(page, program);
  await page.evaluate(() => Object.assign(window, { old: true }));
  await task(page, "写文章页模板").click();
  await part(page, "备注").getByRole("button", { name: "写备注" }).click();
  await part(page, "备注").getByRole("textbox").fill("写到一半");
  late();
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => "old" in window)).toBe(true);
  await part(page, "备注").getByRole("button", { name: "取消" }).click();
  await expect.poll(() => page.evaluate(() => "old" in window).catch(() => true)).toBe(false);
});

test("补-10 正在填新建卡片时不重新打开", async ({ page, program }) => {
  await updateOnce(page);
  await page.goto(program.url);
  await page.evaluate(() => Object.assign(window, { old: true }));
  await page.getByRole("button", { name: "新建", exact: true }).click();
  await page.getByRole("dialog").getByRole("textbox").first().fill("填到一半");
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => "old" in window)).toBe(true);
  await page.keyboard.press("Escape");
});

test("补-11 浏览器标签写明是哪一页、哪张卡片", async ({ page, program }) => {
  await page.goto(program.url);
  await expect(page).toHaveTitle("Sagnex");
  await button(page, "全部").first().click();
  await expect(page).toHaveTitle("全部 · Sagnex");
  await open(page, program);
  await expect(page).toHaveTitle("搭建个人博客 · Sagnex");
  expect((await page.request.get(`${program.url}/icon.svg`)).headers()["content-type"]).toContain("svg");
});

test("补-12 从很长的列表打开卡片再返回，回到原来的地方", async ({ page, program }) => {
  await reading(page, (ws) => many(ws, 20));
  await page.goto(`${program.url}/all`);
  const cards = page.getByRole("main").getByRole("article");
  await expect.poll(() => cards.count()).toBeGreaterThan(60);
  await cards.last().scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => scrollY);
  expect(before).toBeGreaterThan(2000);
  await cards.last().getByRole("button").first().click();
  await expect(page).toHaveURL(/\/cards\//);
  await page.goBack();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(before);
});
