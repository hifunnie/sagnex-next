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

test("详情-16 详情-23 详情-24 拖到别的任务流的任务也是实线，默认排先后，写明移到哪里；改成只关联时都不变，说明先填好", async ({ page, program }) => {
  await open(page, program);
  const before = program.read();
  const drop = async () => {
    await pull(page, "整体测试", "写第一篇");
    await expect(line(page)).toHaveAttribute("data-line", "solid");
    await page.mouse.up();
  };
  await drop();
  const form = dialog(page, "整体测试 → 写第一篇");
  await expect(ways(page).getByRole("button")).toHaveText(["排先后", "只是有关联"]);
  await expect(chosen(page)).toHaveText("排先后");
  await expect(form).toContainText("“写第一篇”移到“开发上线”，接在“整体测试”后面");
  await expect(form).not.toContainText("会断开");
  await page.keyboard.type("一起看");
  await ways(page).getByRole("button", { name: "只是有关联" }).click();
  await expect(form).toContainText("两条任务流都不变");
  await expect(about(page)).toHaveValue("一起看");
  await page.keyboard.press("Enter");
  await expect(toast(page)).toContainText("已关联“写第一篇”");
  expect(program.read().softLinks).toHaveLength(before.softLinks.length + 1);
  expect(program.read().streams).toEqual(before.streams);
  await drop();
  await expect(ways(page)).toHaveCount(0);
  await expect(about(page)).toHaveValue("一起看");
  await confirm(page);
  await expect(toast(page)).toContainText("“写第一篇”移到“开发上线”");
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

/** 给“未命名任务流”写一条备注，它就不会自动消失。 */
async function writeNote(page: Page) {
  await page.evaluate(async () => {
    const body = JSON.stringify({ id: "w1", targetType: "stream", targetId: "write", content: "先写三篇" });
    await fetch("/api/commands/add-note", { method: "POST", headers: { "content-type": "application/json" }, body });
  });
  await page.reload();
}

test("详情-19 详情-25 从任务流的“+”拖到别的任务流，回车就整条并过来，没有说明可写；自己的任务没有反应", async ({ page, program }) => {
  await open(page, program);
  const before = program.read();
  const drop = async () => {
    await pullRoot(page, "开发上线", root(page, "推广"));
    await expect(line(page)).toHaveAttribute("data-line", "solid");
    await expect(linkOf(page, "整体测试")).toHaveAttribute("data-link", "no");
    await page.mouse.up();
    await expect(ways(page).getByRole("button")).toHaveText(["并过来", "只是有关联"]);
  };
  await drop();
  const form = dialog(page, "开发上线 → 推广");
  await expect(form).toContainText("“推广”里没有任务。“推广”的节点消失，写过的内容转给“开发上线”");
  await expect(about(page)).toHaveCount(0);
  await page.keyboard.press("Enter");
  await expect(toast(page)).toContainText("“推广”已并入“开发上线”");
  await expect(lane(page, "推广")).toHaveCount(0);
  expect(program.read().notes.filter((note) => note.targetId === "dev").map((note) => note.content).toSorted()).toEqual(["先想想", "来自任务流“推广”"].toSorted());
  await undo(page);
  expect(program.read()).toEqual(before);
  await drop();
  await ways(page).getByRole("button", { name: "只是有关联" }).click();
  await expect(about(page)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(toast(page)).toContainText("已关联“推广”");
  expect(program.read().streams).toEqual(before.streams);
});

test("连接-6 详情-23 任务拖到任务流节点上，整条接到它后面，节点消失，可以写说明", async ({ page, program }) => {
  await open(page, program);
  const before = program.read();
  await pull(page, "整体测试", root(page, "未命名任务流"));
  await expect(line(page)).toHaveAttribute("data-line", "solid");
  await page.mouse.up();
  await expect(ways(page).getByRole("button")).toHaveText(["接到后面", "只是有关联"]);
  await expect(dialog(page, "整体测试 → 未命名任务流")).toContainText("“未命名任务流”的 1 个任务移到“开发上线”，接在“整体测试”后面");
  await page.keyboard.type("测好再写");
  await page.keyboard.press("Enter");
  await expect(toast(page)).toContainText("已接到“整体测试”后面");
  await expect(lane(page, "未命名任务流")).toHaveCount(0);
  await expect(lane(page, "开发上线").getByRole("button", { name: "写第一篇" })).toBeVisible();
  expect(program.read().hardLinks).toContainEqual(expect.objectContaining({ fromTaskId: "test", toTaskId: "post", description: "测好再写" }));
  await undo(page);
  expect(program.read()).toEqual(before);
});

test("矩阵-3 详情-24 从任务流的“+”拖到别人的任务上，它和后面的移过来，先写明会断开什么", async ({ page, program }) => {
  await open(page, program);
  const before = program.read();
  await pullRoot(page, "未命名任务流", node(page, "整体测试"));
  await page.mouse.up();
  await expect(chosen(page)).toHaveText("移过来");
  const form = dialog(page, "未命名任务流 → 整体测试");
  await expect(form).toContainText("“整体测试”移到“未命名任务流”，直接挂在它下面");
  await expect(form).toContainText(/会断开：.*写文章页模板 → 整体测试/);
  await page.keyboard.press("Enter");
  await expect(toast(page)).toContainText("“整体测试”已移到“未命名任务流”");
  await expect(lane(page, "未命名任务流").getByRole("button", { name: "整体测试" })).toBeVisible();
  const { tasks, hardLinks } = program.read();
  expect(tasks.filter((row) => row.streamId === "write").map((row) => row.id).toSorted()).toEqual(["post", "test"]);
  expect(hardLinks.filter((row) => row.toTaskId === "test")).toEqual([]);
  await undo(page);
  expect(program.read()).toEqual(before);
});

test("详情-25 详情-28 移空了又写过内容的，问怎么办，默认留着，也可以一起删除", async ({ page, program }) => {
  await open(page, program);
  await writeNote(page);
  const before = program.read();
  const drop = async () => {
    await pullRoot(page, "推广", node(page, "写第一篇"));
    await page.mouse.up();
    await expect(dialog(page, "推广 → 写第一篇")).toContainText("“写第一篇”移到“推广”");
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
