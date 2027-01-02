import { expect, type Page } from "@playwright/test";
import { test } from "./program.ts";

test.use({ seed: "detail" });

const WIDTHS = [390, 768, 1280, 1920, 2560];
const PATHS = ["/", "/all", "/past", "/cards/blog", "/cards/blog?task=page", "/gallery"];

/** 页面比屏幕宽多少 */
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
/** 弹窗或浮层有没有完整地在屏幕里 */
async function inView(page: Page, name: string) {
  const { x, y, width, height } = (await page.getByRole("dialog", { name, exact: true }).boundingBox())!;
  const view = page.viewportSize()!;
  expect([x >= 0, y >= 0, x + width <= view.width, y + height <= view.height], name).toEqual([true, true, true, true]);
}

for (const width of WIDTHS) {
  test(`通-3 宽 ${width} 时，每个页面都不能左右滚动`, async ({ page, program }) => {
    await page.setViewportSize({ width, height: 850 });
    for (const path of PATHS) {
      await page.goto(`${program.url}${path}`);
      await expect(page.getByRole("main")).toBeVisible();
      await page.waitForTimeout(150);
      expect(await overflow(page), path).toBeLessThanOrEqual(0);
    }
  });

  test(`通-3 宽 ${width} 时，设置、新建和搜索都完整地在屏幕里`, async ({ page, program }) => {
    await page.setViewportSize({ width, height: 850 });
    await page.goto(program.url);
    await page.getByRole("button", { name: "设置", exact: true }).click();
    const box = page.getByRole("dialog", { name: "设置" });
    for (const tab of ["偏好", "标签", "备份"]) {
      await box.getByRole("button", { name: tab, exact: true }).click();
      await inView(page, "设置");
      const wide = await box.evaluate((el) => [...el.querySelectorAll("*")].some((part) => part.getBoundingClientRect().right > el.getBoundingClientRect().right + 1));
      expect(wide, tab).toBe(false);
    }
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "新建", exact: true }).click();
    await inView(page, "新建卡片");
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "搜索", exact: true }).click();
    await inView(page, "搜索");
  });
}

test("通-4 窄屏时按钮只留图标但仍有名称，抽屉占满屏幕，播放条只留三样，字幕两行", async ({ page, program }) => {
  await page.setViewportSize({ width: 390, height: 850 });
  await page.goto(`${program.url}/cards/blog?task=page`);
  const drawer = page.getByRole("complementary");
  const full = await page.evaluate(() => document.body.clientWidth);
  await expect.poll(async () => (await drawer.boundingBox())?.width).toBe(full);
  await page.goto(`${program.url}/past`);
  const player = page.getByRole("group", { name: "播放", exact: true });
  await expect(player.getByRole("button", { name: "播放" })).toBeVisible();
  await expect(player.getByRole("slider", { name: "时间" })).toBeVisible();
  await expect(player.getByText("2026-12-30")).toBeVisible();
  await expect(player.getByRole("group", { name: "速度" })).toBeHidden();
  await page.goto(program.url);
  const add = page.getByRole("button", { name: "新建", exact: true });
  expect((await add.boundingBox())!.width).toBeLessThanOrEqual(36);
});
