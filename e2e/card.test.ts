import { expect } from "@playwright/test";
import { button, dialog, doneButton, drawer, item, lane, node, open, part, plus, task, toast, undo } from "./card-page.ts";
import { test } from "./program.ts";

test.use({ seed: "detail" });

const WIDTHS = [390, 768, 1280, 1920];

test("顶-2 顶栏换成返回等按钮；在卡片里换来换去，返回仍回到来时的页面", async ({ page, program }) => {
  await page.goto(program.url);
  await page.getByRole("button", { name: "搭建个人博客", exact: true }).click();
  const texts = await page.getByRole("banner").first().getByRole("button").allTextContents();
  expect(texts).toEqual(["返回", "显示已完成 4", "已归档的流 1", "新建任务", ""]);
  await task(page, "写文章页模板").click();
  await task(page, "整体测试").click();
  await expect(page).toHaveURL(/task=test$/);
  await button(page, "返回").click();
  await expect(page.getByRole("heading", { name: "正在进行" })).toBeVisible();
});

test("顶-3 顶-4 在主页面新建卡片，名称必填，完成后直接打开", async ({ page, program }) => {
  await page.goto(`${program.url}/all`);
  await button(page, "新建").click();
  const form = dialog(page, "新建卡片");
  await expect(form.getByRole("button", { name: "新建并打开" })).toBeDisabled();
  await form.getByRole("textbox", { name: "名称" }).fill("学做饭");
  await form.getByRole("textbox", { name: "说明，可以不写" }).fill("先学三道菜");
  await form.getByRole("button", { name: "学习" }).click();
  await form.getByRole("button", { name: "新建并打开" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "学做饭" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "还没有任务" })).toBeVisible();
  const { cards, cardTags, streams } = program.read();
  const made = cards.find((card) => card.title === "学做饭")!;
  expect(made.description).toBe("先学三道菜");
  expect(cardTags.filter((row) => row.cardId === made.id)).toHaveLength(1);
  expect(streams.filter((row) => row.cardId === made.id)).toHaveLength(0);
});

test("顶-3 顶-5 在详情里新建任务，状态只有两种，可以选放在哪里", async ({ page, program }) => {
  await open(page, program);
  await button(page, "新建任务").click();
  const form = dialog(page, "新建任务");
  await form.getByRole("textbox", { name: "名称" }).fill("找人试用");
  await expect(form.getByRole("group", { name: "状态" }).getByRole("button")).toHaveText(["待开始", "进行中"]);
  await form.getByRole("group", { name: "状态" }).getByRole("button", { name: "进行中" }).click();
  await form.getByRole("group", { name: "优先级" }).getByRole("button", { name: "高优" }).click();
  await form.getByRole("button", { name: /^放在哪里/ }).click();
  await page.getByRole("group", { name: "接在某个任务后面" }).getByRole("menuitemradio", { name: "整体测试" }).click();
  await expect(form.getByRole("button", { name: /^放在哪里/ })).toHaveText("接在“整体测试”后面");
  await form.getByRole("button", { name: /^截止日期/ }).click();
  await button(page, "明天").click();
  await form.getByRole("button", { name: "新建", exact: true }).click();
  await expect(drawer(page).getByRole("textbox", { name: "名称" })).toHaveValue("找人试用");
  const ws = program.read();
  const made = ws.tasks.find((row) => row.title === "找人试用")!;
  expect(made).toMatchObject({ streamId: "dev", status: "in_progress", priority: "high", dueAt: "2026-12-31" });
  expect(ws.hardLinks).toContainEqual(expect.objectContaining({ fromTaskId: "test", toTaskId: made.id }));
});

test("详情-1 上方是名称、说明、状态、进度、优先级、标签、关联数、备注数；只有笔能打开抽屉", async ({ page, program }) => {
  await open(page, program);
  const head = page.getByRole("main").locator("header").first();
  for (const text of ["搭建个人博客", "进行中", "4/10 完成", "高优", "学习", "关联 2"]) await expect(head.getByText(text, { exact: true })).toBeVisible();
  await expect(head.getByText(/^备注/)).toHaveCount(0);
  await expect(head.getByRole("button")).toHaveCount(1);
  await head.getByRole("button", { name: "编辑卡片" }).click();
  for (const title of ["标签", "关联", "备注"]) await expect(drawer(page).getByRole("region", { name: title })).toBeVisible();
});

test("详情-2 每条任务流一段，没有名称的写“未命名任务流”，能改名、归档", async ({ page, program }) => {
  await open(page, program);
  await expect(lane(page, "开发上线")).toContainText("先能用，再好看");
  await expect(lane(page, "开发上线")).toContainText("3/8");
  await lane(page, "未命名任务流").getByRole("button", { name: "任务流操作" }).click();
  await expect(item(page, /删除/)).toHaveAttribute("aria-disabled", "true");
  await item(page, "修改名称和说明").click();
  await expect(drawer(page).getByRole("textbox", { name: "名称" })).toBeFocused();
  await page.keyboard.type("写作");
  await page.keyboard.press("Enter");
  await expect(lane(page, "写作")).toBeVisible();
  await lane(page, "写作").getByRole("button", { name: "任务流操作" }).click();
  await item(page, "归档").click();
  await expect(lane(page, "写作")).toHaveCount(0);
  await expect(drawer(page)).toHaveCount(0);
  await undo(page);
  await expect(lane(page, "写作")).toBeVisible();
});

test("详情-3 任务从左到右按先后排，互相不重叠", async ({ page, program }) => {
  await open(page, program);
  await doneButton(page).click();
  const boxes = await lane(page, "开发上线").locator('[data-kind="node"]').evaluateAll((all) => all.map((el) => ({ name: el.querySelector("button")!.textContent, box: el.getBoundingClientRect().toJSON() as DOMRect })));
  expect(boxes).toHaveLength(8);
  const left = (name: string) => boxes.find((row) => row.name === name)!.box.left;
  for (const [from, to] of [["画标志", "设计首页"], ["设计首页", "写文章页模板"], ["选字体", "整体测试"]] as const) expect(left(from)).toBeLessThan(left(to));
  for (const a of boxes) for (const b of boxes) {
    const apart = a.box.right <= b.box.left || b.box.right <= a.box.left || a.box.bottom <= b.box.top || b.box.bottom <= a.box.top;
    expect(a === b || apart, `${a.name} ${b.name}`).toBe(true);
  }
});

test("详情-4 任务显示说明、状态、高优、截止、备注数、关联数，没有的不显示", async ({ page, program }) => {
  await open(page, program);
  const full = node(page, "写文章页模板");
  for (const text of ["标题、正文、上一篇", "进行中", "高优", "01-08"]) await expect(full.getByText(text, { exact: true })).toBeVisible();
  await expect(full.getByLabel("备注 2 条")).toBeVisible();
  await expect(full.getByLabel("关联 1 个")).toBeVisible();
  expect((await node(page, "整体测试").innerText()).trim().split(/\s+/)).toEqual(["整体测试", "待开始"]);
});

test("详情-5 样-2 四种宽度下整个页面都不能左右滚动，任务流在自己那一段滚动", async ({ page, program }) => {
  await open(page, program, "/cards/blog?task=page");
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${width}`).toBe(true);
  }
  await page.setViewportSize({ width: 768, height: 900 });
  const inner = lane(page, "开发上线").locator("div").first();
  expect(await inner.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
});

test("详情-6 详情-7 顶栏按钮和“✓ 数字”是同一个开关；连在一起的合成一个，中间的也收", async ({ page, program }) => {
  await open(page, program);
  const folds = lane(page, "开发上线").getByRole("button", { name: "显示已完成的任务" });
  await expect(folds).toHaveText(["2", "1"]);
  await expect(doneButton(page)).toHaveAttribute("aria-pressed", "false");
  await folds.first().click();
  await expect(doneButton(page)).toHaveAttribute("aria-pressed", "true");
  await expect(folds).toHaveCount(0);
  await expect(task(page, "选字体")).toBeVisible();
  await doneButton(page).click();
  await expect(folds).toHaveCount(2);
});

test("详情-6 打开一个已完成的任务时，按钮也是打开的；收起时抽屉一起关掉", async ({ page, program }) => {
  await open(page, program, "/cards/blog?task=home");
  await expect(doneButton(page)).toHaveAttribute("aria-pressed", "true");
  await expect(task(page, "设计首页")).toBeVisible();
  await doneButton(page).click();
  await expect(doneButton(page)).toHaveAttribute("aria-pressed", "false");
  await expect(drawer(page)).toHaveCount(0);
  await expect(task(page, "设计首页")).toHaveCount(0);
});

test("详情-8 全部完成的任务流收起时不显示，展开后在最下面", async ({ page, program }) => {
  await open(page, program);
  await expect(lane(page, "买域名")).toHaveCount(0);
  await doneButton(page).click();
  await expect(page.getByRole("heading", { name: "已全部完成的任务流 1" })).toBeVisible();
  expect((await lane(page, "买域名").boundingBox())!.y).toBeGreaterThan((await lane(page, "推广").boundingBox())!.y);
});

test("详情-9 全部做完时写明几个任务全部完成，不像空卡片", async ({ page, program }) => {
  await open(page, program, "/cards/trip?task=ticket");
  await drawer(page).getByRole("group", { name: "状态" }).getByRole("button", { name: "已完成" }).click();
  await page.keyboard.press("Enter");
  await expect(toast(page)).toContainText("已改为“已完成”");
  await expect(task(page, "订往返机票")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("heading", { name: "1 个任务全部完成" })).toBeVisible();
  await page.getByRole("main").getByRole("button", { name: "显示已完成" }).click();
  await expect(task(page, "订往返机票")).toBeVisible();
});

test("详情-10 补-8 鼠标经过出现“+”，可以新建前后一步、连到已有的；不能拖线", async ({ page, program }) => {
  await open(page, program);
  const add = node(page, "整体测试").getByRole("button", { name: "接着做什么" });
  await page.mouse.move(5, 500);
  await expect(add.locator("xpath=../..")).toHaveCSS("opacity", "0");
  await node(page, "整体测试").hover();
  await expect(add.locator("xpath=../..")).toHaveCSS("opacity", "1");
  await add.click();
  await expect(page.getByRole("menuitem")).toHaveText(["新建后一步", "新建前一步", "连到已有的任务"]);
  await item(page, "新建前一步").click();
  await expect(button(page, /^放在哪里/)).toHaveText("放在“整体测试”前面");
  await dialog(page, "新建任务").getByRole("textbox", { name: "名称" }).fill("准备清单");
  await button(page, "新建").last().click();
  await expect(task(page, "准备清单")).toBeVisible();
  const { tasks, hardLinks } = program.read();
  const made = tasks.find((row) => row.title === "准备清单")!;
  expect(hardLinks).toContainEqual(expect.objectContaining({ fromTaskId: made.id, toTaskId: "test" }));
});

test("详情-11 详情-12 只列出能连的；合并、拆开后说明结果，可以撤销", async ({ page, program }) => {
  await open(page, program);
  const before = program.read();
  await plus(page, "整体测试", "连到已有的任务");
  const list = dialog(page, "哪个是后一步");
  await expect(list.getByRole("textbox", { name: "搜索任务" })).toBeFocused();
  await expect(list.getByRole("menuitem", { name: /写文章页模板|设计首页|试用现成的/ })).toHaveCount(0);
  await list.getByRole("menuitem", { name: /写第一篇/ }).click();
  await expect(toast(page)).toContainText("已连接，两条任务流合并成一条");
  await expect(lane(page, "未命名任务流")).toHaveCount(0);
  await undo(page);
  await expect(lane(page, "未命名任务流")).toBeVisible();
  await task(page, "写文章页模板").click();
  await part(page, "后一步").locator("div", { has: page.getByRole("button", { name: /提交收录/ }) }).last().getByRole("button", { name: "断开" }).click();
  await expect(toast(page)).toContainText("已断开，拆成 2 条任务流");
  await undo(page);
  expect(program.read()).toEqual(before);
});

test("详情-13 归档后只能看，所有修改按钮都不显示，只留“恢复这张卡片”", async ({ page, program }) => {
  await open(page, program);
  await button(page, "更多操作").click();
  await item(page, "归档").click();
  await expect(page.getByText("只能看，不能改")).toBeVisible();
  await task(page, "写文章页模板").click();
  const names = await page.getByRole("button").evaluateAll((all) => all.filter((el) => !(el as HTMLButtonElement).disabled).map((el) => el.getAttribute("aria-label") ?? el.textContent));
  expect(names.filter((name) => /新建|添加|编辑|修改|删除|更多|操作|接着|断开|解除|保存|写/.test(name) && !/^写|百年孤独/.test(name))).toEqual([]);
  await expect(drawer(page).getByRole("textbox", { name: "名称" })).toHaveJSProperty("readOnly", true);
  await expect(page.getByRole("textbox", { name: "新备注" })).toHaveCount(0);
  await button(page, "查看卡片").click();
  await expect(drawer(page).getByRole("region", { name: "备注" })).toBeVisible();
  await button(page, "恢复这张卡片").click();
  await expect(button(page, "新建任务")).toBeVisible();
});

test("详情-14 已归档的任务流用顶栏按钮显示，在最下面，只能看和恢复", async ({ page, program }) => {
  await open(page, program);
  await expect(lane(page, "旧方案")).toHaveCount(0);
  await button(page, /^已归档的流/).click();
  await node(page, "试用现成的").hover();
  await expect(lane(page, "旧方案").getByRole("button", { name: /操作|接着/ })).toHaveCount(0);
  expect((await lane(page, "旧方案").boundingBox())!.y).toBeGreaterThan((await lane(page, "推广").boundingBox())!.y);
  await lane(page, "旧方案").getByRole("button", { name: "恢复" }).click();
  await expect(button(page, /^已归档的流/)).toHaveCount(0);
  await expect(lane(page, "旧方案").getByRole("button", { name: "任务流操作" })).toBeVisible();
});

test("补-6 没有任务的任务流有虚线框，点了把任务放进来；空的能删，有备注先说明", async ({ page, program }) => {
  await open(page, program);
  await lane(page, "推广").getByRole("button", { name: "任务流操作" }).click();
  await item(page, "删除").click();
  await expect(dialog(page, "删除任务流")).toContainText("1 条备注");
  await page.keyboard.press("Escape");
  await lane(page, "推广").getByRole("button", { name: "添加第一个任务" }).click();
  await dialog(page, "新建任务").getByRole("textbox", { name: "名称" }).fill("发给朋友");
  await dialog(page, "新建任务").getByRole("button", { name: "新建", exact: true }).click();
  await expect(lane(page, "推广").getByRole("button", { name: "发给朋友" })).toBeVisible();
  expect(program.read().tasks.find((row) => row.title === "发给朋友")!.streamId).toBe("spread");
});

test("卡片-3 标签-1 在卡片抽屉里连着选标签，也能当场新建", async ({ page, program }) => {
  await open(page, program);
  await button(page, "编辑卡片").click();
  await drawer(page).getByRole("button", { name: "编辑标签" }).click();
  await page.getByRole("menuitemcheckbox", { name: "学习" }).click();
  await expect(page.getByRole("menuitemcheckbox", { name: "学习" })).toHaveAttribute("aria-checked", "false");
  await item(page, "新建标签").click();
  await dialog(page, "新建标签").getByRole("textbox").fill("写作");
  await dialog(page, "新建标签").getByRole("button", { name: "新建", exact: true }).click();
  await expect(page.getByRole("main").getByText("写作", { exact: true })).toBeVisible();
  expect(program.read().cardTags.filter((row) => row.cardId === "blog")).toHaveLength(1);
});

test("卡片-8 空卡片可以删除，删除后回到来时的页面", async ({ page, program }) => {
  await page.goto(program.url);
  await button(page, "新建").click();
  await page.getByRole("textbox", { name: "名称" }).fill("试一下");
  await button(page, "新建并打开").click();
  await button(page, "更多操作").click();
  await item(page, "删除").click();
  await expect(page.getByRole("heading", { name: "正在进行" })).toBeVisible();
  expect(program.read().cards.some((row) => row.title === "试一下")).toBe(false);
});

test("全部-11 详情里的更多操作不重复添加任务、修改名称和说明、编辑标签", async ({ page, program }) => {
  await open(page, program);
  await button(page, "更多操作").click();
  await expect(item(page, /^整卡暂停/)).toBeVisible();
  await expect(item(page, /添加任务|修改名称和说明|编辑标签/)).toHaveCount(0);
});

test("详情-4 停在任务的状态上显示原因，点它一样打开任务", async ({ page, program }) => {
  await open(page, program);
  const status = node(page, "写文章页模板").getByText("进行中");
  await status.hover();
  await expect(page.getByText("首页定稿了，可以开始")).toBeVisible();
  await status.click();
  await expect(page).toHaveURL(/task=page$/);
});
