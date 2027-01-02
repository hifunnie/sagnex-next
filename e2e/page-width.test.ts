import { expect, type Page } from "@playwright/test";
import { test } from "./program.ts";

test.use({ seed: "detail" });

const WIDTHS = [390, 768, 1280, 1920, 2560];

/** 页面和顶栏的左右边在哪里，都不算边距。 */
const sides = (page: Page) =>
  page.evaluate(() => {
    const inner = (el: Element) => {
      const { left, right } = el.getBoundingClientRect();
      const { paddingLeft, paddingRight } = getComputedStyle(el);
      return [left + parseFloat(paddingLeft), document.body.clientWidth - right + parseFloat(paddingRight)];
    };
    return { main: inner(document.querySelector("main")!), bar: inner(document.querySelector("header")!) };
  });

test("通-7 通-8 每一页的正文都占宽度的 85%，左右一样；顶栏不跟着收窄；手机上正文只留 16", async ({ page, program }) => {
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 850 });
    const want = { main: width > 720 ? width * 0.075 : 16, bar: Math.min(48, Math.max(16, width * 0.02)) };
    for (const path of ["/", "/all", "/cards/blog"]) {
      await page.goto(`${program.url}${path}`);
      await expect(page.getByRole("main")).toBeVisible();
      const { main, bar } = await sides(page);
      for (const side of main) expect(side, `${path} ${width}`).toBeCloseTo(want.main, 0);
      for (const side of bar) expect(side, `${path} ${width}`).toBeCloseTo(want.bar, 0);
    }
  }
});

test("通-7 屏幕越宽，一行排的卡片越多，排满整行；每张都不小于 380", async ({ page, program }) => {
  const columns = [];
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 850 });
    await page.goto(`${program.url}/all`);
    const card = page.getByRole("main").getByRole("article").first();
    await expect(card).toBeVisible();
    const tracks = await card.evaluate((el) => getComputedStyle(el.parentElement!).gridTemplateColumns.split(" ").map(parseFloat));
    columns.push(tracks.length);
    if (width > 390) expect(Math.min(...tracks), `${width}`).toBeGreaterThanOrEqual(380);
    const grid = await card.evaluate((el) => el.parentElement!.getBoundingClientRect().width);
    const { main } = await sides(page);
    expect(grid, `${width}`).toBeCloseTo((await page.evaluate(() => document.body.clientWidth)) - main[0]! - main[1]!, 0);
  }
  expect(columns).toEqual([1, 1, 2, 4, 5]);
});

test("通-7 详情里任务图把正文用满，说明到好读的长度就停；打开抽屉时只让出右边", async ({ page, program }) => {
  await page.setViewportSize({ width: 1920, height: 850 });
  const written = await page.request.post(`${program.url}/api/commands/update-card`, {
    headers: { origin: program.url },
    data: { id: "blog", from: { description: null }, to: { description: "很长的说明。".repeat(40) } },
  });
  expect(written.ok(), await written.text()).toBe(true);
  await page.goto(`${program.url}/cards/blog`);
  const lane = page.getByRole("main").locator("section").first();
  await expect(lane).toBeVisible();
  const about = page.getByRole("main").getByText("很长的说明。");
  const before = (await lane.boundingBox())!;
  expect(before.width).toBeGreaterThan(1600);
  expect((await about.boundingBox())!.width).toBeLessThan(700);
  await page.goto(`${program.url}/cards/blog?task=page`);
  const drawer = (await page.getByRole("complementary").boundingBox())!;
  const after = (await lane.boundingBox())!;
  expect(after.x).toBe(before.x);
  expect(after.x + after.width).toBeLessThanOrEqual(drawer.x);
});
