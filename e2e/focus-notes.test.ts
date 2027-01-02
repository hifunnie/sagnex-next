import { expect, type Page } from "@playwright/test";
import { test } from "./program.ts";

test.beforeEach(async ({ page, program }) => {
  await page.goto(program.url);
  await expect(page.getByRole("heading", { name: "正在进行" })).toBeVisible();
});

const blog = (page: Page) => page.getByRole("article").filter({ has: page.getByRole("button", { name: "搭建个人博客", exact: true }) });
const panel = (page: Page, name: string) => page.getByRole("dialog", { name, exact: true });

/** 备注和它的任务有没有重叠，在任务的哪一边。 */
async function sideOf(page: Page): Promise<string> {
  const task = (await blog(page).locator("[data-kind='focal']").boundingBox())!;
  const notes = (await panel(page, "备注").boundingBox())!;
  if (notes.x >= task.x + task.width) return "右边";
  if (notes.x + notes.width <= task.x) return "左边";
  if (notes.y >= task.y + task.height) return "下方";
  return notes.y + notes.height <= task.y ? "上方" : "挡住了";
}

test("聚焦-16 聚焦-15 备注优先在右边，放不下换到下方，都不挡住任务；写字变高时不换边", async ({ page }) => {
  const button = blog(page).getByRole("button", { name: "备注 2 条" });
  const sides = new Set<string>();
  for (const [width, height] of [[1280, 900], [700, 900], [390, 844], [390, 420]] as const) {
    await page.setViewportSize({ width, height });
    await button.click();
    await expect.poll(() => sideOf(page), `${width}×${height}`).not.toBe("挡住了");
    const side = await sideOf(page);
    sides.add(side);
    await panel(page, "备注").getByRole("button", { name: "写备注" }).click();
    await page.getByRole("textbox", { name: "新备注" }).fill("一行\n".repeat(8));
    expect(await sideOf(page)).toBe(side);
    await page.keyboard.press("Escape");
    await expect(panel(page, "备注")).toHaveCount(0);
  }
  expect([...sides].slice(0, 2)).toEqual(["右边", "下方"]);
});

test("聚焦-12 备注在下方时，从按钮慢慢移过去不会中途消失；没有备注的停着不弹，点一下直接写", async ({ page }) => {
  await page.setViewportSize({ width: 700, height: 900 });
  const button = blog(page).getByRole("button", { name: "备注 2 条" });
  await button.hover();
  const notes = panel(page, "备注");
  await expect(notes).toBeVisible();
  const from = (await button.boundingBox())!;
  const to = (await notes.boundingBox())!;
  const [x, start, end] = [from.x + from.width / 2, from.y + from.height / 2, to.y + 20];
  // 像人一样，用 0.3 秒左右移过去。
  for (let step = 1; step <= 10; step += 1) {
    await page.mouse.move(x, start + ((end - start) * step) / 10);
    await page.waitForTimeout(30);
  }
  await page.waitForTimeout(600);
  await expect(notes).toBeVisible();
  await page.mouse.move(5, 5);
  await expect(notes).toHaveCount(0);

  const empty = page.getByRole("button", { name: "备注 0 条" }).first();
  await empty.hover();
  await page.waitForTimeout(500);
  await expect(notes).toHaveCount(0);
  await empty.click();
  await expect(page.getByRole("textbox", { name: "新备注" })).toBeFocused();
});
