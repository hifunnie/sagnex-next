import { expect, type Page } from "@playwright/test";
import { button, lines, middle, node, seek } from "./past-page.ts";
import { test } from "./program.ts";

test.use({ seed: "detail" });

test.beforeEach(async ({ page, program }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(`${program.url}/past`);
  await expect(node(page, "写文章页模板")).toHaveCount(1);
});

const chosen = (page: Page, name: string) => button(page, `只看哪张卡片：${name}`);

/** 任务右边有没有字：展开成名称时才有。让开圆点本身 */
async function inks(page: Page, title: string) {
  const { x, y } = await middle(node(page, title));
  return page.locator("canvas").evaluate(
    (el: HTMLCanvasElement, at) => {
      const box = el.getBoundingClientRect();
      const { data } = el.getContext("2d")!.getImageData(at.x - box.left + 11, at.y - box.top - 5, 18, 10);
      return data.filter((value, index) => index % 4 === 0 && value < 60).length;
    },
    { x, y },
  );
}

test("过去-3 缩小后放不下的变成绿点，字幕正说到的仍有名称，暂停的也有", async ({ page }) => {
  await seek(page, "2026-12-06T08:00:00.000Z");
  await expect(lines(page).last()).toContainText("暂停联系搬家公司");
  await expect.poll(() => inks(page, "联系搬家公司")).toBeGreaterThan(15);
  await expect.poll(() => inks(page, "选型号")).toBeGreaterThan(15);
  await page.mouse.move(640, 400);
  await page.mouse.wheel(0, 700);
  await expect.poll(() => inks(page, "选型号")).toBe(0);
  await expect.poll(() => inks(page, "联系搬家公司")).toBeGreaterThan(15);
});

test("过去-9 点卡片空白处只看这张，点外面或“看全部”回到所有卡片", async ({ page }) => {
  const beside = async () => {
    const { x, y } = await middle(node(page, "联系搬家公司"));
    return { x, y: y + 36 };
  };
  const first = await beside();
  await page.mouse.click(first.x, first.y);
  await expect(chosen(page, "搬家整理")).toBeVisible();
  await page.mouse.click(5, 300);
  await expect(chosen(page, "所有卡片")).toBeVisible();
  await expect.poll(async () => Math.abs((await beside()).x - first.x)).toBeLessThan(1);
  await page.mouse.click(first.x, first.y);
  await expect(chosen(page, "搬家整理")).toBeVisible();
  await button(page, "看全部").click();
  await expect(chosen(page, "所有卡片")).toBeVisible();
});

test("过去-9 有固定住的小卡片时，点别处只收起它", async ({ page }) => {
  await node(page, "写文章页模板").press("Enter");
  const small = page.getByRole("dialog", { name: "写文章页模板" });
  await expect(small).toBeVisible();
  const { x, y } = await middle(node(page, "联系搬家公司"));
  await page.mouse.click(x, y + 36);
  await expect(small).toHaveCount(0);
  await expect(chosen(page, "所有卡片")).toBeVisible();
  await page.mouse.click(x, y + 36);
  await expect(chosen(page, "搬家整理")).toBeVisible();
});

test("件-15 从任务一下移到小卡片上，小卡片不收起；从小卡片移开才收起", async ({ page }) => {
  const { x, y } = await middle(node(page, "写文章页模板"));
  const small = page.getByRole("dialog", { name: "写文章页模板" });
  await page.mouse.move(x, y);
  await expect(small).toBeVisible();
  const box = (await small.boundingBox())!;
  // 中间不经过别处，“离开任务”和“到了小卡片上”同时发生。
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForTimeout(500);
  await expect(small).toBeVisible();
  await page.mouse.move(5, 300);
  await expect(small).toHaveCount(0);
});
