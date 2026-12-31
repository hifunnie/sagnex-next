import { expect, type Page } from "@playwright/test";
import { dialog, doneButton, drawer, item, lane, node, open, task, toast, undo } from "./card-page.ts";
import { test } from "./program.ts";

test.use({ seed: "detail" });

const middleOf = async (page: Page, name: string) => {
  const box = (await node(page, name).boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};
/** 从一个任务的“+”按下，拖到另一个任务或某个位置上，先不松手。 */
async function pull(page: Page, name: string, to: string | { x: number; y: number }) {
  await node(page, name).hover();
  await node(page, name).getByRole("button", { name: "接着做什么" }).hover();
  await page.mouse.down();
  // 按下时页面可能刚滚动过，所以这时才量。
  const at = typeof to === "string" ? await middleOf(page, to) : to;
  await page.mouse.move(at.x, at.y, { steps: 6 });
}
const line = (page: Page) => page.locator("svg[data-line]");
const linkOf = (page: Page, name: string) => node(page, name).locator("xpath=ancestor::*[@data-flow-node][1]");

test("补-8 详情-16 同一条任务流里拖过去，实线，直接连成后一步，可以撤销", async ({ page, program }) => {
  await open(page, program);
  const before = program.read();
  await pull(page, "接上评论功能", "提交收录");
  await expect(linkOf(page, "提交收录")).toHaveAttribute("data-link", "over");
  await expect(linkOf(page, "整体测试")).toHaveAttribute("data-link", "yes");
  await expect(line(page)).toHaveAttribute("data-line", "solid");
  await page.mouse.up();
  await expect(toast(page)).toContainText("已连接");
  await expect(page.getByRole("menu")).toHaveCount(0);
  expect(program.read().hardLinks).toContainEqual(expect.objectContaining({ fromTaskId: "talk", toTaskId: "seo" }));
  await undo(page);
  expect(program.read()).toEqual(before);
});

test("详情-16 拖到别的任务流，虚线，松手后选后一步或只是有关联，都能撤销", async ({ page, program }) => {
  await open(page, program);
  const before = program.read();
  const drop = async () => {
    await pull(page, "整体测试", "写第一篇");
    await expect(line(page)).toHaveAttribute("data-line", "dashed");
    await page.mouse.up();
  };
  await drop();
  const menu = dialog(page, "连到“写第一篇”");
  await expect(menu.getByRole("menuitem")).toHaveCount(2);
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  expect(program.read()).toEqual(before);

  await drop();
  await item(page, /^只是有关联/).click();
  await expect(toast(page)).toContainText("已关联“写第一篇”");
  expect(program.read().softLinks).toHaveLength(before.softLinks.length + 1);
  expect(program.read().streams).toEqual(before.streams);
  // 关联过了，就不再给这一项。
  await drop();
  await expect(menu.getByRole("menuitem")).toHaveCount(1);
  await item(page, /^作为后一步/).click();
  await expect(toast(page)).toContainText("两条任务流合并成一条");
  await expect(lane(page, "未命名任务流")).toHaveCount(0);
  await undo(page);
  await expect(lane(page, "未命名任务流")).toBeVisible();
});

test("详情-15 不能连的变淡、没反应；放在空白处或按 Esc 取消；点一下仍是菜单，抽屉不会关", async ({ page, program }) => {
  await open(page, program);
  const before = program.read();
  await task(page, "整体测试").click();
  await expect(drawer(page)).toBeVisible();
  // 设计首页在前面，连过去会绕成一圈。
  await pull(page, "整体测试", "写文章页模板");
  await expect(linkOf(page, "写文章页模板")).toHaveAttribute("data-link", "no");
  await page.mouse.up();
  await expect(line(page)).toHaveCount(0);
  await expect(page.locator("[data-link]")).toHaveCount(0);
  const blank = (await page.getByRole("heading", { level: 1 }).boundingBox())!;
  await pull(page, "整体测试", { x: blank.x + 5, y: blank.y + 5 });
  await page.mouse.up();
  await pull(page, "整体测试", "写第一篇");
  await page.keyboard.press("Escape");
  await expect(line(page)).toHaveCount(0);
  await page.mouse.up();
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(drawer(page)).toBeVisible();
  expect(program.read()).toEqual(before);
  await node(page, "整体测试").getByRole("button", { name: "接着做什么" }).click();
  await expect(item(page, "新建后一步")).toBeVisible();
});

test("详情-15 拖到边上时，任务流和页面自动滚动", async ({ page, program }) => {
  await page.setViewportSize({ width: 800, height: 420 });
  await open(page, program);
  await doneButton(page).click();
  const scroll = lane(page, "开发上线").locator("[data-flow-scroll]");
  await scroll.evaluate((el) => (el.scrollLeft = 0));
  const box = (await scroll.boundingBox())!;
  const first = lane(page, "开发上线").locator('[data-kind="node"]').first();
  await first.hover();
  await first.getByRole("button", { name: "接着做什么" }).hover();
  await page.mouse.down();
  await page.mouse.move(box.x + box.width - 6, box.y + 40, { steps: 5 });
  await expect.poll(() => scroll.evaluate((el) => el.scrollLeft)).toBeGreaterThan(60);
  await page.mouse.move(box.x + 200, 415, { steps: 5 });
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(60);
  await page.keyboard.press("Escape");
  const still = await page.evaluate(() => window.scrollY);
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => window.scrollY)).toBe(still);
  await page.mouse.up();
});
