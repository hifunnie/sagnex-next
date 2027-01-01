import { expect } from "@playwright/test";
import { button, dialog, drawer, item, node, open, part, task, toast, undo } from "./card-page.ts";
import { test } from "./program.ts";

test.use({ seed: "detail" });

test("抽屉-1 选中的任务看得见，不被抽屉挡住；窄屏上抽屉占满", async ({ page, program }) => {
  for (const width of [768, 1280, 1920]) {
    await page.setViewportSize({ width, height: 700 });
    await open(page, program, "/cards/blog?task=test");
    const panel = (await drawer(page).boundingBox())!;
    expect(panel.width).toBeCloseTo(408, 1);
    await expect(async () => {
      const box = (await node(page, "整体测试").boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(panel.x);
      expect(box.y).toBeGreaterThanOrEqual(56);
      expect(box.y + box.height).toBeLessThanOrEqual(700);
    }).toPass({ timeout: 3000 });
  }
  // 抽屉很高时，里面的内容也从上往下挨着排，不会被撑开。
  await page.setViewportSize({ width: 1280, height: 1600 });
  await open(page, program, "/cards/blog?task=page");
  const priority = (await drawer(page).getByRole("group", { name: "优先级" }).boundingBox())!;
  const status = (await drawer(page).getByRole("group", { name: "状态", exact: true }).boundingBox())!;
  expect(priority.y - status.y - status.height).toBeLessThan(80);
  await page.setViewportSize({ width: 390, height: 700 });
  const wide = (await page.getByRole("banner").first().boundingBox())!.width;
  await expect.poll(async () => (await drawer(page).boundingBox())!.width).toBeCloseTo(wide, 1);
});

test("抽屉-1 打开抽屉时左边不动，只有会被挡住的那条任务流自己滚动", async ({ page, program }) => {
  for (const width of [1100, 1500, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await open(page, program);
    const title = page.getByRole("heading", { level: 1 });
    await node(page, "写第一篇").scrollIntoViewIfNeeded();
    const before = { title: await title.boundingBox(), task: await node(page, "写第一篇").boundingBox() };
    await task(page, "写第一篇").click();
    await expect(drawer(page)).toBeVisible();
    const after = { title: await title.boundingBox(), task: await node(page, "写第一篇").boundingBox() };
    expect([after.title!.x, after.title!.y, after.task!.x]).toEqual([before.title!.x, before.title!.y, before.task!.x]);
  }
});

test("抽屉-2 名称和说明直接改，离开就保存；名称不能空着；可以撤销", async ({ page, program }) => {
  await open(page, program, "/cards/blog?task=page");
  const name = drawer(page).getByRole("textbox", { name: "名称" });
  await name.fill("写文章模板");
  await drawer(page).getByRole("textbox", { name: "说明" }).fill("第一行\n第二行");
  await expect(toast(page)).toContainText("名称已保存");
  await drawer(page).getByRole("textbox", { name: "说明" }).blur();
  await expect(toast(page)).toContainText("说明已保存");
  expect(program.read().tasks.find((row) => row.id === "page")).toMatchObject({ title: "写文章模板", description: "第一行\n第二行" });
  await undo(page);
  await expect(drawer(page).getByRole("textbox", { name: "说明" })).toHaveValue("标题、正文、上一篇");
  await name.fill(" ");
  await name.press("Enter");
  await expect(page.getByRole("alert")).toContainText("名称不能空着");
  await expect(name).toHaveValue("写文章模板");
});

test("抽屉-2 名称和说明在点别处、按 Esc 或返回时都会保存", async ({ page, program }) => {
  await page.goto(program.url);
  await page.getByRole("button", { name: "搭建个人博客", exact: true }).click();
  await task(page, "写文章页模板").click();
  const about = drawer(page).getByRole("textbox", { name: "说明" });
  const saved = () => program.read().tasks.find((row) => row.id === "page")!.description;
  await about.fill("点了别的任务");
  await task(page, "整体测试").click();
  await expect.poll(saved).toBe("点了别的任务");
  await task(page, "写文章页模板").click();
  await about.fill("按了 Esc");
  await page.keyboard.press("Escape");
  await expect.poll(saved).toBe("按了 Esc");
  await task(page, "写文章页模板").click();
  await about.fill("后退了");
  await page.goBack();
  await expect.poll(saved).toBe("后退了");
});

test("抽屉-3 备注写到一半，点别处不关闭并提示；按 Esc 算取消，不留草稿", async ({ page, program }) => {
  await open(page, program, "/cards/blog?task=page");
  const notes = part(page, "备注");
  const input = notes.getByRole("textbox", { name: "新备注" });
  await expect(input).toHaveCount(0);
  await notes.getByRole("button", { name: "写备注" }).click();
  await expect(input).toBeFocused();
  await input.fill("没写完");
  for (const elsewhere of [task(page, "整体测试"), drawer(page).getByRole("button", { name: "关闭" }), button(page, "返回")]) {
    await elsewhere.click();
    await expect(toast(page)).toContainText("请先保存或取消");
    await expect(input).toHaveValue("没写完");
    await expect(input).toBeFocused();
  }
  await page.keyboard.press("Escape");
  await expect(input).toHaveCount(0);
  await expect(drawer(page)).toBeVisible();
  await notes.getByRole("button", { name: "写备注" }).click();
  await expect(input).toHaveValue("");
  await task(page, "整体测试").click();
  await expect(page).toHaveURL(/task=test$/);
});

test("补-7 连不上时，说明里写的内容还在，重试后保存", async ({ page, program }) => {
  await open(page, program, "/cards/blog?task=page");
  const about = drawer(page).getByRole("textbox", { name: "说明" });
  await about.fill("断线时改的");
  await program.stop();
  await about.blur();
  await expect(page.getByRole("alert")).toContainText("还没有保存");
  await expect(about).toHaveValue("断线时改的");
  await program.start();
  await page.getByRole("alert").getByRole("button", { name: "重试" }).click();
  await expect(toast(page)).toContainText("说明已保存");
  expect(program.read().tasks.find((row) => row.id === "page")!.description).toBe("断线时改的");
});

test("抽屉-4 件-13 点空白处、叉或 Esc 关闭；每次只关最上面一层，光标回到原处", async ({ page, program }) => {
  await open(page, program);
  const start = task(page, "写文章页模板");
  await start.click();
  await page.mouse.click(500, 880);
  await expect(drawer(page)).toHaveCount(0);
  await start.click();
  await drawer(page).getByRole("button", { name: "关闭" }).click();
  await expect(drawer(page)).toHaveCount(0);
  await start.focus();
  await page.keyboard.press("Enter");
  await drawer(page).getByRole("button", { name: "任务操作" }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(drawer(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(drawer(page)).toHaveCount(0);
  await expect(start).toBeFocused();
});

test("抽屉-5 记录-2 选新状态后写原因，确定才一起保存；取消不变；之后只能看", async ({ page, program }) => {
  await open(page, program, "/cards/blog?task=test");
  const status = drawer(page).getByRole("group", { name: "状态" });
  const reason = drawer(page).getByRole("textbox", { name: /^为什么改成/ });
  const events = () => program.read().statusEvents.filter((row) => row.taskId === "test").sort((a, b) => a.seq - b.seq);
  await expect(status.getByRole("button")).toHaveText(["待开始", "进行中", "已暂停", "已完成"]);
  await expect(reason).toHaveCount(0);
  await status.getByRole("button", { name: "已暂停" }).click();
  await expect(drawer(page).getByRole("textbox", { name: "为什么改成“已暂停”" })).toBeFocused();
  await expect(node(page, "整体测试")).toHaveAttribute("data-status", "todo");
  await reason.fill("等模板");
  await task(page, "写文章页模板").click();
  await expect(toast(page)).toContainText("请先保存或取消");
  await drawer(page).getByRole("button", { name: "取消" }).click();
  await expect(reason).toHaveCount(0);
  await expect(status.getByRole("button", { pressed: true })).toHaveText("待开始");
  expect(events()).toEqual([]);

  await status.getByRole("button", { name: "已暂停" }).click();
  await expect(reason).toHaveValue("");
  await reason.fill("等模板写完");
  await reason.press("Enter");
  await expect(node(page, "整体测试")).toHaveAttribute("data-status", "paused");
  await expect(reason).toHaveCount(0);
  await status.getByRole("button", { name: "待开始" }).click();
  await drawer(page).getByRole("button", { name: "确定" }).click();
  await expect(toast(page)).toContainText("已改为“待开始”");
  expect(events().map((row) => [row.toStatus, row.desc])).toEqual([["paused", "等模板写完"], ["todo", null]]);
  await drawer(page).getByText("状态记录").click();
  await expect(drawer(page).getByText("等模板写完")).toBeVisible();
  await expect(drawer(page).getByRole("textbox")).toHaveCount(2);
});

test("补-7 连不上时，写好的原因还在，重试后状态和原因一起保存", async ({ page, program }) => {
  await open(page, program, "/cards/blog?task=test");
  await drawer(page).getByRole("group", { name: "状态" }).getByRole("button", { name: "已暂停" }).click();
  const reason = drawer(page).getByRole("textbox", { name: /^为什么改成/ });
  await reason.fill("断线");
  await program.stop();
  await reason.press("Enter");
  await expect(page.getByRole("alert")).toContainText("还没有保存");
  await expect(reason).toHaveValue("断线");
  await program.start();
  await page.getByRole("alert").getByRole("button", { name: "重试" }).click();
  await expect(node(page, "整体测试")).toHaveAttribute("data-status", "paused");
  await expect(reason).toHaveCount(0);
  expect(program.read().statusEvents.filter((row) => row.taskId === "test").map((row) => row.desc)).toEqual(["断线"]);
});

test("抽屉-5 卡片-6 卡片-7 整卡暂停、一起恢复", async ({ page, program }) => {
  await open(page, program);
  await button(page, "更多操作").click();
  await item(page, /整卡暂停/).click();
  await page.getByRole("textbox", { name: "原因，可以不写" }).fill("出差");
  await dialog(page, "整卡暂停").getByRole("button", { name: "暂停", exact: true }).click();
  await expect(toast(page)).toContainText("已暂停 2 个任务");
  expect(program.read().statusEvents.filter((row) => row.desc === "出差" && row.batchId)).toHaveLength(2);
  await button(page, "更多操作").click();
  await item(page, /一起恢复/).click();
  await expect(toast(page)).toContainText("已恢复 2 个任务");
});

test("抽屉-6 前一步没做完时照样能改，提示里说一句", async ({ page, program }) => {
  await open(page, program, "/cards/blog?task=seo");
  await drawer(page).getByRole("group", { name: "状态" }).getByRole("button", { name: "进行中" }).click();
  await page.keyboard.press("Enter");
  await expect(toast(page)).toContainText("已改为“进行中”，前一步“写文章页模板”还没有做完");
  expect(program.read().tasks.find((row) => row.id === "seo")!.status).toBe("in_progress");
});

test("抽屉-7 卡片和任务流的状态写明由任务算出来", async ({ page, program }) => {
  for (const query of ["card=blog", "stream=dev"]) {
    await open(page, program, `/cards/blog?${query}`);
    await expect(drawer(page).getByText("由任务算出来，不能直接改")).toBeVisible();
    await expect(drawer(page).getByRole("group", { name: "状态" })).toHaveCount(0);
  }
});

test("抽屉-8 卡片的关联包括里面的，写明来自哪一个；能添加、写说明、解除", async ({ page, program }) => {
  await open(page, program, "/cards/blog?card=blog");
  const links = part(page, "关联");
  await expect(links).toContainText("来自“写文章页模板”");
  await links.getByRole("button", { name: "添加关联" }).click();
  await page.getByRole("textbox", { name: "搜索卡片、任务流、任务" }).fill("搬家");
  await expect(item(page, /换新手机|春节去云南/)).toHaveCount(0);
  await item(page, /^搬家整理/).click();
  await expect(dialog(page, "搭建个人博客 和 搬家整理").getByRole("textbox", { name: "说明，可以不写" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(toast(page)).toContainText("已关联“搬家整理”");
  await links.getByRole("button", { name: "写关联说明" }).first().click();
  await page.getByRole("textbox", { name: /什么关系/ }).fill("都在一月");
  await dialog(page, "关联说明").getByRole("button", { name: "保存" }).click();
  await expect(links).toContainText("都在一月");
  await links.getByRole("button", { name: "解除关联" }).first().click();
  await expect(links).not.toContainText("都在一月");
  await links.getByRole("button", { name: /百年孤独/ }).click();
  await expect(page).toHaveURL(/\/cards\/read\?task=book$/);
});

test("抽屉-9 备注新的在上，改过的写“已修改”，能删除和撤销", async ({ page, program }) => {
  await open(page, program, "/cards/blog?task=page");
  const notes = part(page, "备注");
  await notes.getByRole("button", { name: "写备注" }).click();
  await notes.getByRole("textbox").fill("最新的");
  await notes.getByRole("textbox").press("Control+Enter");
  await expect(notes.getByRole("listitem")).toContainText(["最新的", "先做最简单的", "目录以后再加"]);
  await notes.getByRole("button", { name: "修改备注" }).first().click();
  await page.getByRole("textbox", { name: "内容" }).fill("改过的");
  await dialog(page, "修改备注").getByRole("button", { name: "保存" }).click();
  await expect(notes.getByRole("listitem").first()).toContainText("已修改");
  await notes.getByRole("button", { name: "删除备注" }).first().click();
  await expect(notes.getByRole("listitem")).toHaveCount(2);
  await undo(page);
  await expect(notes.getByRole("listitem").first()).toContainText("改过的");
});

test("抽屉-10 没有备注和记录、不会断开时直接删", async ({ page, program }) => {
  await open(page, program, "/cards/blog?task=seo");
  await button(page, "任务操作").click();
  await item(page, "删除").click();
  await expect(toast(page)).toContainText("任务已删除");
  await expect(drawer(page)).toHaveCount(0);
  await expect(task(page, "提交收录")).toHaveCount(0);
});

test("抽屉-10 先说明会删掉多少；前后都有任务时选接上或断开，默认接上", async ({ page, program }) => {
  await open(page, program, "/cards/blog?task=page");
  const before = program.read();
  const ask = async () => {
    await button(page, "任务操作").click();
    await item(page, "删除").click();
  };
  const form = dialog(page, "删除任务");
  await ask();
  await expect(form).toContainText("2 条备注、1 条状态记录、1 个关联");
  await expect(form.getByRole("button", { name: /^接上/ })).toHaveAttribute("aria-pressed", "true");
  await form.getByRole("button", { name: "删除", exact: true }).click();
  await expect(form).toHaveCount(0);
  expect(program.read().hardLinks.filter((row) => row.fromTaskId === "home")).toHaveLength(5);
  await undo(page);
  expect(program.read()).toEqual(before);
  await expect(drawer(page)).toHaveCount(0);
  await task(page, "写文章页模板").click();
  await ask();
  await form.getByRole("button", { name: /^断开/ }).click();
  await form.getByRole("button", { name: "删除", exact: true }).click();
  await expect(toast(page)).toContainText("任务已删除");
  const after = program.read();
  expect(after.streams).toEqual(before.streams);
  expect(after.hardLinks.some((row) => row.fromTaskId === "home")).toBe(false);
});
