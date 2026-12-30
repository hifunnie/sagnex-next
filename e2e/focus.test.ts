import { expect, type Page } from "@playwright/test";
import { test } from "./program.ts";

test.beforeEach(async ({ page, program }) => {
  await page.goto(program.url);
  await expect(page.getByRole("heading", { name: "正在进行" })).toBeVisible();
});

const card = (page: Page, name: string) => page.getByRole("article").filter({ has: page.getByRole("button", { name, exact: true }) });
const blog = (page: Page) => card(page, "搭建个人博客");
const names = (page: Page, area: string) => page.getByRole("region", { name: area }).getByRole("article").getByRole("heading").allTextContents();
const panel = (page: Page, name: string) => page.getByRole("dialog", { name, exact: true });
const toast = (page: Page) => page.getByRole("status");
const WIDTHS = [390, 768, 1280, 1920];

async function writeNote(page: Page, text: string) {
  await blog(page).getByRole("button", { name: /^备注/ }).click();
  const write = panel(page, "备注").getByRole("button", { name: "写备注" });
  if (await write.isVisible()) await write.click();
  await page.getByRole("textbox", { name: "新备注" }).fill(text);
}

test("顶-1 左边三个页面，右边搜索、设置、新建；换页面时位置不变，能后退", async ({ page }) => {
  const bar = page.getByRole("banner").first();
  const texts = await bar.getByRole("button").evaluateAll((all) => all.map((el) => el.getAttribute("aria-label") ?? el.textContent));
  expect(texts).toEqual(["聚焦", "全部", "过去", "搜索", "设置", "新建"]);
  const nav = page.getByRole("navigation", { name: "主页面" });
  const before = await nav.boundingBox();
  await nav.getByRole("button", { name: "全部" }).click();
  await expect(page).toHaveURL(/\/all$/);
  await expect(nav.getByRole("button", { name: "全部" })).toHaveAttribute("aria-current", "page");
  expect(await nav.boundingBox()).toEqual(before);
  await page.goBack();
  await expect(page.getByRole("heading", { name: "正在进行" })).toBeVisible();
});

test("聚焦-1 聚焦-2 分正在进行和已暂停两区，最近动过的在前，不含已归档和没开始的", async ({ page }) => {
  expect(await names(page, "正在进行")).toEqual(["春节去云南", "搭建个人博客"]);
  expect(await names(page, "已暂停")).toEqual(["搬家整理"]);
  await expect(page.getByText("换新手机")).toHaveCount(0);
  await expect(page.getByText("读书计划")).toHaveCount(0);
});

test("聚焦-2 聚焦-3 样-2 卡片至少 390 宽，一样高，切换时高度不变，也不会左右滚动", async ({ page }) => {
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    const boxes = await page.getByRole("article").evaluateAll((all) => all.map((el) => el.getBoundingClientRect().toJSON() as DOMRect));
    expect(new Set(boxes.map((box) => Math.round(box.height))).size, `${width}`).toBe(1);
    if (width > 390) expect(Math.min(...boxes.map((box) => box.width))).toBeGreaterThanOrEqual(390);
    expect(new Set(boxes.map((box) => box.left)).size > 1).toBe(width > 768);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${width} 能左右滚动`).toBe(true);
    const height = (await blog(page).boundingBox())!.height;
    await blog(page).getByRole("button", { name: "下一个任务", exact: true }).click();
    await expect(blog(page).getByText("接上评论功能")).toBeVisible();
    expect((await blog(page).boundingBox())!.height).toBe(height);
    await blog(page).getByRole("button", { name: "上一个任务", exact: true }).click();
  }
});

test("聚焦-4 名称旁边是进度，点名称进入详情，返回后还在聚焦", async ({ page }) => {
  await expect(blog(page).getByText("1/7", { exact: true })).toBeVisible();
  await blog(page).getByRole("button", { name: "搭建个人博客" }).click();
  await expect(page).toHaveURL(/\/cards\/blog$/);
  await page.getByRole("button", { name: "返回" }).click();
  await expect(blog(page)).toBeVisible();
});

test("聚焦-5 有高优才显示高优，后面是标签", async ({ page }) => {
  await expect(blog(page).getByText("高优", { exact: true })).toHaveCount(1);
  await expect(blog(page).getByText("学习", { exact: true })).toBeVisible();
  await expect(card(page, "春节去云南").getByText("高优")).toHaveCount(0);
});

test("聚焦-6 两个切换按钮一直在；没起名的写“未命名任务流”；只有一个可选时不能点", async ({ page }) => {
  await expect(blog(page).getByText("开发上线")).toBeVisible();
  await blog(page).getByRole("button", { name: "下一个任务流" }).click();
  await expect(blog(page).getByText("未命名任务流")).toBeVisible();
  await expect(blog(page).getByText("写第一篇")).toBeVisible();
  for (const kind of ["任务流", "任务"]) {
    const group = card(page, "搬家整理").getByRole("group", { name: kind, exact: true });
    await expect(group).toBeVisible();
    await expect(group.getByRole("button", { name: `下一个${kind}` })).toBeDisabled();
  }
});

test("聚焦-7 样-4 前后的任务在两边用线连起来，不显示名称", async ({ page }) => {
  const focal = (await blog(page).locator('[data-kind="focal"]').boundingBox())!;
  const before = (await blog(page).getByRole("button", { name: "设计首页 · 已完成" }).boundingBox())!;
  const after = (await blog(page).getByRole("button", { name: "接上评论功能 · 已暂停" }).boundingBox())!;
  expect(before.x + before.width).toBeLessThan(focal.x);
  expect(after.x).toBeGreaterThan(focal.x + focal.width);
  await expect(blog(page).locator("svg path[d*='C']").first()).toBeAttached();
  await expect(blog(page).getByText("设计首页")).toHaveCount(0);
});

test("聚焦-8 聚焦的任务显示名称、说明、状态、截止日期和备注；停在状态上才显示原因", async ({ page }) => {
  const focal = blog(page).locator('[data-kind="focal"]');
  for (const text of ["写文章页模板", "标题、正文、上一篇", "进行中", "01-08 截止"]) await expect(focal.getByText(text)).toBeVisible();
  await expect(focal.getByRole("button", { name: "备注 2 条" })).toBeVisible();
  await expect(focal.getByText("高优")).toHaveCount(0);
  await expect(page.getByText("首页定稿了，可以开始")).toHaveCount(0);
  await focal.getByText("进行中").hover();
  await expect(page.getByText("首页定稿了，可以开始")).toBeVisible();
  await blog(page).getByRole("button", { name: "下一个任务流" }).click();
  await expect(focal.getByText("高优")).toBeVisible();
});

test("聚焦-9 默认先选进行中的；选过的，离开再回来还在原处", async ({ page }) => {
  await expect(blog(page).getByText("写文章页模板")).toBeVisible();
  await blog(page).getByRole("button", { name: "下一个任务", exact: true }).click();
  await page.getByRole("navigation").getByRole("button", { name: "过去" }).click();
  await page.getByRole("navigation").getByRole("button", { name: "聚焦" }).click();
  await expect(blog(page).getByText("接上评论功能")).toBeVisible();
});

test("聚焦-10 两边各最多两个，多的收进“+N”，点开是列表", async ({ page }) => {
  await expect(blog(page).getByRole("button", { name: "其他后一步 2 个" })).toHaveText("+2");
  await blog(page).getByRole("button", { name: "其他后一步 2 个" }).click();
  await expect(panel(page, "其他后一步").getByRole("menuitem")).toHaveCount(2);
});

test("聚焦-11 点进行中或已暂停的切换过去，点其他的进入详情并打开它", async ({ page }) => {
  await blog(page).getByRole("button", { name: "接上评论功能 · 已暂停" }).click();
  await expect(blog(page).getByText("先比较两种现成的")).toBeVisible();
  await blog(page).getByRole("button", { name: "写文章页模板 · 进行中" }).click();
  await blog(page).getByRole("button", { name: "设计首页 · 已完成" }).click();
  await expect(page).toHaveURL(/\/cards\/blog\?task=home$/);
  await expect(page.getByRole("complementary").getByRole("textbox", { name: "名称" })).toHaveValue("设计首页");
});

test("聚焦-12 鼠标停在备注上就显示，移开收起；点一下固定，点别处收起", async ({ page }) => {
  const button = blog(page).getByRole("button", { name: "备注 2 条" });
  const notes = panel(page, "备注");
  await button.hover();
  await expect(notes.getByRole("listitem")).toHaveCount(2);
  await expect(button).not.toBeFocused();
  await notes.getByText("目录以后再加").hover();
  await page.waitForTimeout(400);
  await expect(notes).toBeVisible();
  await page.mouse.move(5, 500);
  await expect(notes).toHaveCount(0);
  await button.click();
  await page.mouse.move(5, 500);
  await page.waitForTimeout(400);
  await expect(notes).toBeVisible();
  await page.mouse.click(5, 500);
  await expect(notes).toHaveCount(0);
  await button.hover();
  await notes.getByText("目录以后再加").click();
  await page.mouse.move(5, 500);
  await page.waitForTimeout(400);
  await expect(notes).toBeVisible();
});

test("抽屉-3 聚焦页的备注写到一半，点别处不关闭并提示；取消后不留草稿", async ({ page }) => {
  await writeNote(page, "没写完");
  await page.getByRole("navigation").getByRole("button", { name: "全部" }).click();
  await expect(toast(page)).toContainText("请先保存或取消");
  await expect(page).toHaveURL(/\/$/);
  const input = page.getByRole("textbox", { name: "新备注" });
  await expect(input).toHaveValue("没写完");
  await expect(input).toBeFocused();
  await page.keyboard.press("Control+k");
  await expect(panel(page, "搜索")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(panel(page, "备注")).toHaveCount(0);
  await writeNote(page, "");
  await expect(input).toHaveValue("");
  await panel(page, "备注").getByRole("button", { name: "取消" }).click();
  await expect(input).toHaveCount(0);
  await expect(panel(page, "备注").getByRole("listitem")).toHaveCount(2);
});

test("聚焦-12 先看已有的备注，新的在前，改过的写“已修改”；再点“写备注”", async ({ page, program }) => {
  await blog(page).getByRole("button", { name: "备注 2 条" }).click();
  const notes = panel(page, "备注").getByRole("listitem");
  await expect(notes).toContainText(["先做最简单的", "目录以后再加"]);
  await expect(notes.first()).toContainText("已修改");
  await expect(page.getByRole("textbox")).toHaveCount(0);
  await panel(page, "备注").getByRole("button", { name: "写备注" }).click();
  const input = page.getByRole("textbox", { name: "新备注" });
  await expect(input).toBeFocused();
  await expect(panel(page, "备注").getByRole("button", { name: "保存" })).toBeDisabled();
  await input.fill("新写的");
  await input.press("Control+Enter");
  await expect(toast(page)).toContainText("备注已保存");
  await expect(panel(page, "备注").getByRole("listitem")).toHaveCount(3);
  await expect(input).toHaveCount(0);
  expect(program.read().notes.filter((note) => note.content === "新写的")).toMatchObject([{ targetType: "task", targetId: "page" }]);
});

test("聚焦-12 这一页不能改状态", async ({ page }) => {
  await blog(page).getByText("进行中", { exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page).toHaveURL(/\/$/);
});

test("聚焦-13 聚焦-14 算-5 快到期只列任务，分三组，写明所属卡片", async ({ page }) => {
  const button = page.getByRole("button", { name: "快到期 4，逾期 1" });
  await expect(button).toHaveText("快到期 4逾期 1");
  await button.click();
  const list = panel(page, "14 天内到期的任务");
  await expect(list.getByRole("group", { name: "已逾期" }).getByRole("menuitem")).toHaveText(["联系搬家公司搬家整理逾期 2 天"]);
  await expect(list.getByRole("group", { name: "三天内" }).getByRole("menuitem")).toHaveText(["加上订阅搭建个人博客明天截止"]);
  await expect(list.getByRole("group", { name: "之后" }).getByRole("menuitem")).toHaveText(["读《百年孤独》读书计划01-02 截止", "写文章页模板搭建个人博客01-08 截止"]);
  await list.getByRole("menuitem", { name: /百年孤独/ }).click();
  await expect(page).toHaveURL(/\/cards\/read\?task=book$/);
});

test("补-1 件-9 可以从提示里撤销，提示消失或刷新页面后用 Ctrl + Z 一步步撤", async ({ page, program }) => {
  await writeNote(page, "第一条");
  await page.keyboard.press("Control+Enter");
  await expect(blog(page).getByRole("button", { name: "备注 3 条" })).toBeVisible();
  await toast(page).getByRole("button", { name: "撤销" }).click();
  await expect(toast(page)).toHaveText("已撤销");
  await expect(blog(page).getByRole("button", { name: "备注 2 条" })).toBeVisible();

  for (const text of ["第一条", "第二条"]) {
    await page.keyboard.press("Escape");
    await writeNote(page, text);
    await page.keyboard.press("Control+Enter");
    await expect(page.getByRole("textbox")).toHaveCount(0);
  }
  await page.reload();
  const count = (n: number) => expect(blog(page).getByRole("button", { name: `备注 ${n} 条` })).toBeVisible();
  await count(4);
  await page.keyboard.press("Control+z");
  await count(3);
  expect(program.read().notes.map((note) => note.content)).toContain("第一条");
  await page.keyboard.press("Control+z");
  await count(2);
  await page.keyboard.press("Control+z");
  await expect(page.getByRole("alert")).toContainText("没有可以撤销的操作了");
});

test("补-1 在输入框里 Ctrl + Z 只撤销打字", async ({ page }) => {
  await writeNote(page, "");
  await page.keyboard.type("保存的");
  await page.keyboard.press("Control+Enter");
  const input = page.getByRole("textbox", { name: "新备注" });
  await expect(input).toHaveCount(0);
  await panel(page, "备注").getByRole("button", { name: "写备注" }).click();
  await page.keyboard.type("abc");
  await page.keyboard.press("Control+z");
  await expect(input).not.toHaveValue("abc");
  await expect(blog(page).getByRole("button", { name: "备注 3 条" })).toBeVisible();
});

test("补-2 之后又改过时说明原因，不改动内容", async ({ page, program }) => {
  await writeNote(page, "会被改的");
  await page.keyboard.press("Control+Enter");
  await expect(toast(page)).toContainText("备注已保存");
  const [note] = program.read().notes.filter((row) => row.content === "会被改的");
  await page.request.post(`${program.url}/api/commands/update-note`, {
    headers: { origin: program.url },
    data: { id: note!.id, from: "会被改的", to: "别处改过" },
  });
  await expect(panel(page, "备注").getByText("别处改过")).toBeVisible();
  await toast(page).getByRole("button", { name: "撤销" }).click();
  await expect(page.getByRole("alert")).toContainText("同一处之后又改过");
  expect(program.read().notes.map((row) => row.content)).toContain("别处改过");
});

test("补-7 连不上时红色提示和重试，写的内容不丢，重试成功只写一条", async ({ page, program }) => {
  await writeNote(page, "断线时写的");
  await program.stop();
  await expect(page.getByRole("alert")).toContainText("连不上服务");
  await page.keyboard.press("Control+Enter");
  await expect(page.getByRole("alert")).toContainText("还没有保存");
  await expect(page.getByRole("alert").getByRole("button", { name: "重试" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "新备注" })).toHaveValue("断线时写的");
  await program.start();
  await page.getByRole("alert").getByRole("button", { name: "重试" }).click();
  await expect(toast(page)).toContainText("备注已保存");
  await expect(page.getByRole("textbox", { name: "新备注" })).toHaveCount(0);
  expect(program.read().notes.filter((note) => note.content === "断线时写的")).toHaveLength(1);
});

test("补-7 重新连上后，提示自动收起", async ({ page, program }) => {
  await program.stop();
  await expect(page.getByRole("alert")).toContainText("连不上服务");
  await program.start();
  await page.getByRole("alert").getByRole("button", { name: "重试" }).click();
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("通-3 窄屏时按钮只留图标，“新建”仍有名称", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const add = page.getByRole("button", { name: "新建" });
  expect((await add.boundingBox())!.width).toBeLessThanOrEqual(36);
  await expect(page.getByText("Sagnex", { exact: true })).toBeHidden();
});
