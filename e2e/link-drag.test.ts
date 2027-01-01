import { expect, type Locator, type Page } from "@playwright/test";
import { confirm, dialog, doneButton, drawer, item, lane, node, open, root, task, toast, undo } from "./card-page.ts";
import { test } from "./program.ts";

test.use({ seed: "detail" });

const middleOf = async (target: Locator) => {
  const box = (await target.boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};
/** 从一个任务的“+”按下，拖到另一个任务或某个位置上，先不松手。 */
async function pull(page: Page, name: string, to: string | Locator | { x: number; y: number }) {
  await node(page, name).hover();
  await node(page, name).getByRole("button", { name: "接着做什么" }).hover();
  await page.mouse.down();
  // 按下时页面可能刚滚动过，所以这时才量。
  const at = typeof to === "string" ? await middleOf(node(page, to)) : "x" in to ? to : await middleOf(to);
  await page.mouse.move(at.x, at.y, { steps: 6 });
}
const line = (page: Page) => page.locator("svg[data-line]");
const linkOf = (page: Page, name: string) => node(page, name).locator("xpath=ancestor::*[@data-flow-node][1]");

const ways = (page: Page) => page.getByRole("group", { name: "怎么连" });
const about = (page: Page) => page.getByRole("textbox", { name: "说明，可以不写" });
const chosen = (page: Page) => ways(page).locator('[aria-pressed="true"]');

test("补-8 详情-16 详情-22 详情-25 同一条任务流里拖过去是实线，松手弹窗，直接打字、按回车就排好先后", async ({ page, program }) => {
  await open(page, program);
  const before = program.read();
  const drop = async () => {
    await pull(page, "接上评论功能", "提交收录");
    await expect(linkOf(page, "提交收录")).toHaveAttribute("data-link", "over");
    await expect(linkOf(page, "整体测试")).toHaveAttribute("data-link", "yes");
    await expect(line(page)).toHaveAttribute("data-line", "solid");
    await page.mouse.up();
    await expect(dialog(page, "接上评论功能 → 提交收录")).toContainText("先做“接上评论功能”，再做“提交收录”");
  };
  await drop();
  await expect(chosen(page)).toHaveText("排先后");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(program.read()).toEqual(before);
  await drop();
  await expect(about(page)).toBeFocused();
  await page.keyboard.type("评论好了再给人看");
  await page.keyboard.press("Enter");
  await expect(toast(page)).toContainText("已连接");
  expect(program.read().hardLinks).toContainEqual(expect.objectContaining({ fromTaskId: "talk", toTaskId: "seo", description: "评论好了再给人看" }));
  await undo(page);
  expect(program.read()).toEqual(before);
});

test("详情-16 详情-23 详情-24 拖到别的任务流的任务是虚线，默认只关联；选排先后会合并；关联过的只剩一种，说明先填好", async ({ page, program }) => {
  await open(page, program);
  const before = program.read();
  const drop = async (shape: string) => {
    await pull(page, "整体测试", "写第一篇");
    await expect(line(page)).toHaveAttribute("data-line", shape);
    await page.mouse.up();
  };
  await drop("dashed");
  const form = dialog(page, "整体测试 → 写第一篇");
  await expect(ways(page).getByRole("button")).toHaveText(["排先后", "只是有关联"]);
  await expect(chosen(page)).toHaveText("只是有关联");
  await expect(form).toContainText("两条任务流都不变");
  await page.keyboard.type("一起看");
  await ways(page).getByRole("button", { name: "排先后" }).click();
  await expect(form).toContainText("两条任务流合并，留下“开发上线”");
  await expect(about(page)).toHaveValue("一起看");
  await ways(page).getByRole("button", { name: "只是有关联" }).click();
  await page.keyboard.press("Enter");
  await expect(toast(page)).toContainText("已关联“写第一篇”");
  expect(program.read().softLinks).toHaveLength(before.softLinks.length + 1);
  expect(program.read().streams).toEqual(before.streams);
  await drop("solid");
  await expect(ways(page)).toHaveCount(0);
  await expect(about(page)).toHaveValue("一起看");
  await confirm(page);
  await expect(toast(page)).toContainText("两条任务流合并成一条");
  await expect(lane(page, "未命名任务流")).toHaveCount(0);
  expect(program.read().hardLinks).toContainEqual(expect.objectContaining({ fromTaskId: "test", toTaskId: "post", description: "一起看" }));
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

/** 从任务流节点的“+”拖到另一个任务流的节点，或者一个任务上，先不松手。 */
async function pullRoot(page: Page, name: string, to: Locator) {
  await root(page, name).getByRole("button", { name: "新建任务" }).hover();
  await page.mouse.down();
  const at = await middleOf(to);
  await page.mouse.move(at.x, at.y, { steps: 6 });
}

test("详情-19 从任务流的“+”拖到别的任务流是虚线，按回车只关联；并入要自己选，没有说明可写；自己的任务没有反应", async ({ page, program }) => {
  await open(page, program);
  const before = program.read();
  const drop = async () => {
    await pullRoot(page, "未命名任务流", root(page, "开发上线"));
    await expect(line(page)).toHaveAttribute("data-line", "dashed");
    await expect(linkOf(page, "写第一篇")).toHaveAttribute("data-link", "no");
    await page.mouse.up();
    await expect(ways(page).getByRole("button")).toHaveText(["并入这一条", "只是有关联"]);
  };
  await drop();
  await page.keyboard.press("Enter");
  await expect(toast(page)).toContainText("已关联“开发上线”");
  expect(program.read().streams).toEqual(before.streams);
  await undo(page);
  await drop();
  await ways(page).getByRole("button", { name: "并入这一条" }).click();
  await expect(about(page)).toHaveCount(0);
  await expect(page.getByRole("group", { name: /空了/ })).toHaveCount(0);
  await page.keyboard.press("Enter");
  await expect(toast(page)).toContainText("已并入“开发上线”");
  await expect(lane(page, "未命名任务流")).toHaveCount(0);
  await undo(page);
  expect(program.read()).toEqual(before);
});

test("详情-23 从任务流的“+”拖到别人的任务上，可以移过来，连在一起的一起移", async ({ page, program }) => {
  await open(page, program);
  await pullRoot(page, "未命名任务流", node(page, "整体测试"));
  await page.mouse.up();
  await expect(chosen(page)).toHaveText("只是有关联");
  await ways(page).getByRole("button", { name: "移过来" }).click();
  await expect(dialog(page, "未命名任务流 → 整体测试")).toContainText("一共 8 个任务移到“未命名任务流”");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("详情-25 详情-28 任务拖到任务流节点上是实线，回车就移过去；移空了问怎么办，默认留着，也可以一起删除", async ({ page, program }) => {
  await open(page, program);
  // 让“未命名任务流”写过内容，才会问。
  await page.evaluate(async () => {
    const body = JSON.stringify({ id: "w1", targetType: "stream", targetId: "write", content: "先写三篇" });
    await fetch("/api/commands/add-note", { method: "POST", headers: { "content-type": "application/json" }, body });
  });
  await page.reload();
  const before = program.read();
  const drop = async () => {
    await pull(page, "写第一篇", root(page, "推广"));
    await expect(line(page)).toHaveAttribute("data-line", "solid");
    await page.mouse.up();
    await expect(dialog(page, "写第一篇 → 推广")).toContainText("“写第一篇”移到“推广”");
  };
  const emptied = page.getByRole("group", { name: "原来的“未命名任务流”空了，怎么办？" });
  await drop();
  await expect(emptied.locator('[aria-pressed="true"]')).toHaveText("留着");
  await page.keyboard.press("Enter");
  await expect(toast(page)).toContainText("已移到“推广”");
  await expect(lane(page, "推广").getByRole("button", { name: "写第一篇" })).toBeVisible();
  await expect(lane(page, "未命名任务流")).toBeVisible();
  await undo(page);
  await drop();
  await emptied.getByRole("button", { name: "一起删除" }).click();
  await expect(page.getByRole("dialog")).toContainText("会一起删掉 1 条备注");
  await page.keyboard.press("Enter");
  await expect(lane(page, "未命名任务流")).toHaveCount(0);
  await undo(page);
  expect(program.read()).toEqual(before);
});

test("详情-26 详情-27 有说明的先后线中间有圆点，停着就显示；抽屉里能看、能改", async ({ page, program }) => {
  await open(page, program, "/cards/blog?task=seo");
  const dot = page.getByRole("button", { name: /^先后的说明/ });
  await expect(dot).toHaveCount(0);
  const steps = drawer(page).getByRole("region", { name: "前一步" });
  await steps.getByRole("button", { name: "写先后说明" }).click();
  await page.keyboard.type("模板定了才有东西可收");
  await page.keyboard.press("Enter");
  await expect(steps).toContainText("模板定了才有东西可收");
  await page.keyboard.press("Escape");
  await expect(drawer(page)).toHaveCount(0);
  await expect(dot).toHaveCount(1);
  await dot.hover();
  await expect(dialog(page, "先后的说明")).toContainText("模板定了才有东西可收");
  await page.mouse.move(5, 5);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await dot.click();
  await expect(dialog(page, "先后的说明")).toBeVisible();
});
