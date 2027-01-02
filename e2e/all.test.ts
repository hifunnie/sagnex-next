import { expect, type Page } from "@playwright/test";
import { button, dialog, drawer, item, toast } from "./card-page.ts";
import { test } from "./program.ts";

test.use({ seed: "detail" });

const bar = (page: Page) => page.getByRole("search", { name: "查找卡片" });
const box = (page: Page) => bar(page).getByRole("textbox");
const cards = (page: Page) => page.getByRole("main").getByRole("article");
const card = (page: Page, name: string) => cards(page).filter({ hasText: name });
const names = (page: Page) => cards(page).getByRole("heading").allTextContents();
const show = async (page: Page, name: string) => {
  await button(page, /^看哪些卡片/).click();
  await page.getByRole("menuitemradio", { name, exact: true }).click();
};
const filter = async (page: Page, ...choices: string[]) => {
  await bar(page).getByRole("button", { name: "筛选", exact: true }).click();
  for (const name of choices) await page.getByRole("menuitemcheckbox", { name, exact: true }).click();
  await page.keyboard.press("Escape");
};

test.beforeEach(async ({ page, program }) => {
  await page.goto(`${program.url}/all`);
  await expect(cards(page)).toHaveCount(4);
});

test("全部-1 通-3 宽屏时放在一行，窄屏时搜索框单独一行，都不左右滚动", async ({ page }) => {
  const parts = () => bar(page).locator("> *").evaluateAll((all) => all.map((el) => Math.round(el.getBoundingClientRect().top + el.getBoundingClientRect().height / 2)));
  for (const width of [1920, 1280, 768, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const rows = new Set(await parts());
    if (width >= 1280) expect([...rows]).toHaveLength(1);
    else expect([...rows].length).toBeGreaterThan(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  }
});

test("全部-2 现成的选择，默认是全部未完成", async ({ page }) => {
  await button(page, /^看哪些卡片/).click();
  await expect(page.getByRole("menuitemradio")).toHaveText(["全部未完成", "正在进行", "已暂停", "快到期的", "全部卡片", "已归档"]);
  await expect(page.getByRole("menuitemradio", { checked: true })).toHaveText("全部未完成");
  await page.keyboard.press("Escape");
  for (const [name, expected] of [
    ["已暂停", ["搬家整理"]],
    ["快到期的", ["搬家整理", "搭建个人博客", "读书计划"]],
    ["已归档", ["换新手机"]],
  ] as const) {
    await show(page, name);
    await expect.poll(async () => (await names(page)).toSorted()).toEqual([...expected].toSorted());
  }
});

test("全部-3 全部-4 同类满足一个、不同类都满足；小块可以单个去掉，也能一下清空", async ({ page }) => {
  await filter(page, "待开始", "还没有任务", "学习");
  await expect(button(page, /^看哪些卡片/)).toHaveText("自选条件");
  await expect(cards(page)).toHaveCount(1);
  await expect(card(page, "搭建个人博客")).toBeVisible();
  await button(page, "去掉“学习”").click();
  await expect.poll(() => names(page)).toEqual(expect.arrayContaining(["搭建个人博客", "搬家整理", "春节去云南"]));
  await button(page, "清空").click();
  await expect(button(page, /^看哪些卡片/)).toHaveText("全部卡片");
  await expect(bar(page).getByRole("button", { name: /^去掉/ })).toHaveCount(0);
});

test("全部-4 用星星保存条件，之后可以直接选，搜索的文字不保存", async ({ page, program }) => {
  await filter(page, "学习");
  await box(page).fill("博客");
  await button(page, "保存这组筛选").click();
  await expect(dialog(page, "保存这组筛选").getByRole("button", { name: "保存", exact: true })).toBeDisabled();
  await dialog(page, "保存这组筛选").getByRole("textbox").fill("学习类");
  await dialog(page, "保存这组筛选").getByRole("button", { name: "保存", exact: true }).click();
  await expect(toast(page)).toContainText("筛选已保存");
  await expect(button(page, /^看哪些卡片/)).toHaveText("学习类");
  await expect(button(page, "保存这组筛选")).toHaveCount(0);
  expect(program.read().savedFilters.map((row) => [row.name, row.filter.keyword])).toEqual([["学习类", ""]]);
  await button(page, "清空").click();
  await show(page, "学习类");
  await expect(cards(page)).toHaveCount(1);
  await expect(button(page, "去掉“学习”")).toBeVisible();
});

test("全部-5 四种排序，没有日期的排最后", async ({ page }) => {
  await expect(button(page, /^排序/)).toHaveText("按优先级");
  await button(page, /^排序/).click();
  await expect(page.getByRole("menuitemradio")).toHaveText(["按优先级", "按最近动过", "按最早的截止", "按新建时间"]);
  await page.getByRole("menuitemradio", { name: "按最早的截止" }).click();
  await expect.poll(() => names(page)).toEqual(["搬家整理", "搭建个人博客", "读书计划", "春节去云南"]);
});

test("全部-6 切换卡片和关系图、去别的页面再回来，条件不变", async ({ page }) => {
  await filter(page, "学习");
  await box(page).fill("博客");
  await bar(page).getByRole("button", { name: "关系图" }).click();
  await expect(box(page)).toHaveValue("博客");
  // 另外两张是和它有关联的，变淡（关系图-6）。
  await expect(page.locator("[data-node]:not([data-look])")).toHaveCount(1);
  await expect(page.locator('[data-node][data-look="quiet"]')).toHaveCount(2);
  await page.getByRole("navigation").getByRole("button", { name: "聚焦" }).click();
  await page.getByRole("navigation").getByRole("button", { name: "全部" }).click();
  await expect(box(page)).toHaveValue("博客");
  await expect(button(page, "去掉“学习”")).toBeVisible();
});

test("全部-7 没有结果时说明原因，可以清空筛选", async ({ page }) => {
  await box(page).fill("不存在的词");
  await expect(page.getByRole("heading", { name: "没有找到“不存在的词”" })).toBeVisible();
  await expect(page.getByText("现在看的是“全部未完成”")).toBeVisible();
  await button(page, "清空筛选").click();
  await expect(cards(page)).toHaveCount(4);
  await expect(button(page, /^看哪些卡片/)).toHaveText("全部卡片");
});

test("全部-8 全部-9 样-4 左下是数量，右下只写一样；不写卡片的截止日期", async ({ page }) => {
  await expect(card(page, "搭建个人博客").locator("footer")).toHaveText("4 条任务流2 个关联1 个任务临近截止");
  await expect(card(page, "搬家整理").locator("footer")).toHaveText("1 条任务流0 个关联1 个任务逾期");
  await expect(card(page, "春节去云南").locator("footer")).toHaveText("1 条任务流1 个关联12-08 动过");
  await expect(page.getByRole("main").getByText(/截止日期|01-20/)).toHaveCount(0);
  await expect(page.getByRole("main").getByText("写文章页模板")).toHaveCount(0);
});

test("全部-10 点卡片进详情；点搜到的内容直接打开那一项", async ({ page }) => {
  await button(page, /^春节去云南$/).click();
  await expect(page).toHaveURL(/\/cards\/trip$/);
  await page.goBack();
  await box(page).fill("最简单");
  await expect(cards(page)).toHaveCount(1);
  await button(page, "打开搜到的“先做最简单的”").click();
  await expect(page).toHaveURL(/\/cards\/blog\?task=page$/);
  await expect(drawer(page)).toBeVisible();
});

test("全部-11 更多操作和详情里一样；有任务时不能删除；归档的只能恢复", async ({ page, program }) => {
  await card(page, "春节去云南").getByRole("button", { name: "更多操作" }).click();
  for (const name of ["新建任务流", "修改名称和说明", "归档"]) await expect(item(page, name)).toBeVisible();
  for (const name of [/^编辑标签/, /^整卡暂停/]) await expect(item(page, name)).toBeVisible();
  await expect(item(page, /删除/)).toHaveAttribute("aria-disabled", "true");
  await expect(item(page, /删除/)).toContainText("有任务时只能归档");
  await item(page, "归档").click();
  await expect(card(page, "春节去云南")).toHaveCount(0);
  await show(page, "已归档");
  await card(page, "春节去云南").getByRole("button", { name: "更多操作" }).click();
  await expect(page.getByRole("menuitem")).toHaveText(["恢复这张卡片"]);
  await item(page, "恢复这张卡片").click();
  await expect(card(page, "春节去云南")).toHaveCount(0);
  expect(program.read().cards.find((row) => row.id === "trip")?.archivedAt).toBeNull();
});

test("全部-12 没有任务的卡片在进度条位置显示“新建第一条任务流”，有空任务流时写“添加第一个任务”", async ({ page }) => {
  await button(page, "新建").click();
  await dialog(page, "新建卡片").getByRole("textbox", { name: "名称" }).fill("空卡片");
  await button(page, "新建并打开").click();
  await button(page, "返回").click();
  await card(page, "空卡片").getByRole("button", { name: "新建第一条任务流" }).click();
  await page.getByRole("dialog").getByRole("textbox", { name: "名称" }).fill("第一步");
  await page.getByRole("dialog").getByRole("button", { name: /^新建/ }).click();
  await expect(drawer(page)).toContainText("第一步");
  await button(page, "返回").click();
  await card(page, "空卡片").getByRole("button", { name: "添加第一个任务" }).click();
  await page.getByRole("button", { name: "添加第一个任务" }).click();
  await page.getByRole("dialog").getByRole("textbox", { name: "名称" }).fill("马上做");
  await page.getByRole("dialog").getByRole("button", { name: /^新建/ }).click();
  await expect(drawer(page)).toBeVisible();
  await button(page, "返回").click();
  await expect(card(page, "空卡片")).toContainText("0/1");
});
