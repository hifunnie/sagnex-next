import { expect, type Page } from "@playwright/test";
import { button, dialog, drawer, item, open, task } from "./card-page.ts";
import { test } from "./program.ts";

test.use({ seed: "detail" });

const box = (page: Page) => dialog(page, "搜索").getByRole("textbox");
const rows = (page: Page) => dialog(page, "搜索").getByRole("menuitem");
const find = async (page: Page, text: string) => {
  await page.keyboard.press("Control+k");
  await box(page).fill(text);
};

test("顶-6 用按钮或 Ctrl + K 打开，没输入时显示最近动过的卡片", async ({ page, program }) => {
  await page.goto(program.url);
  await button(page, /搜索/).click();
  await expect(box(page)).toBeFocused();
  await expect(rows(page)).toHaveText(["春节去云南", "搬家整理", "搭建个人博客", "读书计划"]);
  await page.keyboard.press("Escape");
  await expect(dialog(page, "搜索")).toHaveCount(0);
  await page.goto(`${program.url}/all`);
  await page.getByRole("search").getByRole("textbox").click();
  await page.keyboard.press("Control+k");
  await expect(box(page)).toBeFocused();
});

test("顶-6 内容还没读到时按 Ctrl + K，读到后就打开", async ({ page, program }) => {
  await page.route("**/api/**", async (route) => {
    await new Promise((done) => setTimeout(done, 400));
    await route.continue();
  });
  await page.goto(program.url);
  await expect(button(page, "新建")).toBeVisible();
  await page.keyboard.press("Control+k");
  await expect(rows(page)).toHaveCount(4);
});

test("顶-6 能找到卡片、任务流、任务、备注，已归档的有标明", async ({ page, program }) => {
  await page.goto(program.url);
  await expect(button(page, "新建")).toBeVisible();
  for (const [text, name] of [
    ["搬家整", "搬家整理卡片"],
    ["推广", "推广任务流 · 搭建个人博客"],
    ["选字", "选字体任务 · 搭建个人博客"],
    ["最简单", "先做最简单的“写文章页模板”的备注"],
    ["换新", "换新手机卡片已归档"],
    ["试用", "试用现成的任务 · 搭建个人博客已归档"],
  ] as const) {
    await find(page, text);
    await expect(rows(page)).toHaveText([name]);
    await page.keyboard.press("Escape");
    await expect(dialog(page, "搜索")).toHaveCount(0);
  }
  await find(page, "没有这个");
  await expect(dialog(page, "搜索")).toContainText("没有找到");
});

test("顶-7 选中后打开所在卡片和抽屉；收起的已完成任务先展开；回车打开第一条", async ({ page, program }) => {
  await open(page, program);
  await expect(task(page, "选字体").or(task(page, "画标志")).first()).toBeHidden();
  await find(page, "画标志");
  await expect(rows(page)).toHaveCount(1);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/task=logo$/);
  await expect(task(page, "画标志")).toBeInViewport();
  await expect(drawer(page)).toContainText("画标志");
  await find(page, "推广");
  await item(page, /推广/).click();
  await expect(drawer(page)).toContainText("推广");
  await expect(dialog(page, "搜索")).toHaveCount(0);
});

test("件-12 打开搜索时，开着的列表收起来；已有弹窗时不再叠一个", async ({ page, program }) => {
  await page.goto(`${program.url}/all`);
  await button(page, /^排序/).click();
  await page.keyboard.press("Control+k");
  await expect(dialog(page, "搜索")).toBeVisible();
  await expect(page.getByRole("menuitemradio")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await button(page, "新建").click();
  await page.keyboard.press("Control+k");
  await expect(dialog(page, "搜索")).toHaveCount(0);
});
