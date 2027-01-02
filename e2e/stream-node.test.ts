import { expect } from "@playwright/test";
import { button, dialog, drawer, item, lane, node, open, part, root, toast, undo } from "./card-page.ts";
import { test } from "./program.ts";

test.use({ seed: "detail" });

test("顶-3 顶-5 在详情里新建任务流：写名称，按回车接着一行一个写任务，没有先后", async ({ page, program }) => {
  await open(page, program);
  const before = program.read();
  await button(page, "新建任务流").click();
  const form = dialog(page, "新建任务流");
  await expect(form.getByRole("button", { name: "新建", exact: true })).toBeDisabled();
  await page.keyboard.type("云南准备");
  await page.keyboard.press("Enter");
  await page.keyboard.type("订酒店");
  await page.keyboard.press("Enter");
  await page.keyboard.type("买保险");
  await page.keyboard.press("Enter");
  await expect(form.getByRole("textbox", { name: /^任务/ })).toHaveValue("订酒店\n买保险\n");
  await form.getByRole("button", { name: "新建", exact: true }).click();
  await expect(drawer(page).getByRole("textbox", { name: "名称" })).toHaveValue("云南准备");
  const made = program.read();
  const stream = made.streams.find((row) => row.title === "云南准备")!;
  expect(made.tasks.filter((row) => row.streamId === stream.id).map((row) => row.title).toSorted()).toEqual(["买保险", "订酒店"]);
  expect(made.hardLinks).toEqual(before.hardLinks);
  const [hotel, insurance] = [(await node(page, "订酒店").boundingBox())!, (await node(page, "买保险").boundingBox())!];
  expect(hotel.x).toBe(insurance.x);
  expect(hotel.y).toBeLessThan(insurance.y);
  await undo(page);
  expect(program.read()).toEqual(before);
});

test("顶-8 详情-19 从任务流的“+”新建任务，写明放在哪里，状态只有两种", async ({ page, program }) => {
  await open(page, program);
  await root(page, "开发上线").getByRole("button", { name: "新建任务" }).click();
  const form = dialog(page, "新建任务");
  await expect(form).toContainText("放进“开发上线”");
  await expect(form.getByRole("button", { name: /^放在哪里/ })).toHaveCount(0);
  await form.getByRole("textbox", { name: "名称" }).fill("找人试用");
  await form.getByRole("textbox", { name: "备注，可以不写" }).fill("先找三个朋友");
  await expect(form.getByRole("group", { name: "状态" }).getByRole("button")).toHaveText(["待开始", "进行中"]);
  await form.getByRole("group", { name: "状态" }).getByRole("button", { name: "进行中" }).click();
  await form.getByRole("group", { name: "优先级" }).getByRole("button", { name: "高优" }).click();
  await form.getByRole("button", { name: /^截止日期/ }).click();
  await button(page, "明天").click();
  await form.getByRole("button", { name: "新建", exact: true }).click();
  await expect(drawer(page).getByRole("textbox", { name: "名称" })).toHaveValue("找人试用");
  const ws = program.read();
  const made = ws.tasks.find((row) => row.title === "找人试用")!;
  expect(made).toMatchObject({ streamId: "dev", status: "in_progress", priority: "high", dueAt: "2026-12-31" });
  expect(ws.notes.filter((row) => row.targetId === made.id).map((row) => row.content)).toEqual(["先找三个朋友"]);
  await expect(part(page, "备注")).toContainText("先找三个朋友");
  expect(ws.hardLinks.filter((row) => [row.fromTaskId, row.toTaskId].includes(made.id))).toEqual([]);
  await expect(part(page, "前一步")).toContainText("没有，直接挂在任务流下面");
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

test("详情-17 详情-18 任务流的节点是一块浅底，没有边框，操作都在里面；点名称打开抽屉；到任务的线不能点", async ({ page, program }) => {
  await open(page, program);
  const head = root(page, "开发上线");
  for (const text of ["先能用，再好看", "3/8"]) await expect(head.getByText(text, { exact: true })).toBeVisible();
  const bg = (target: typeof head) => target.evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(["rgba(0, 0, 0, 0)", await bg(node(page, "整体测试"))]).not.toContain(await bg(head));
  const [box, more, add] = [(await head.boundingBox())!, (await head.getByRole("button", { name: "任务流操作" }).boundingBox())!, (await head.getByRole("button", { name: "新建任务" }).boundingBox())!];
  expect(more.x + more.width).toBeLessThan(box.x + box.width);
  expect(more.y).toBeGreaterThanOrEqual(box.y);
  expect(Math.abs(add.x + add.width / 2 - box.x - box.width)).toBeLessThan(1);
  await expect(head).toHaveCSS("border-top-width", "0px");
  await expect(root(page, "推广").getByLabel("备注 1 条")).toBeVisible();
  const belong = lane(page, "开发上线").locator("[data-belong] path").first();
  expect(await belong.evaluate((el) => getComputedStyle(el).pointerEvents)).toBe("none");
  await head.getByRole("button", { name: "开发上线" }).click();
  await expect(drawer(page).getByRole("textbox", { name: "名称" })).toHaveValue("开发上线");
});

test("详情-20 流-4 更多操作里并入另一条，只列出同一张卡片里没归档的；只有一条时说明原因", async ({ page, program }) => {
  await open(page, program);
  const before = program.read();
  await root(page, "未命名任务流").getByRole("button", { name: "任务流操作" }).click();
  await item(page, "并入另一条").click();
  await expect(page.getByRole("menuitem")).toHaveText(["开发上线", "买域名", "推广"]);
  await item(page, "推广").click();
  await expect(toast(page)).toContainText("已并入“推广”");
  await expect(lane(page, "推广").getByRole("button", { name: "写第一篇" })).toBeVisible();
  expect(program.read().hardLinks).toEqual(before.hardLinks);
  await undo(page);
  expect(program.read()).toEqual(before);
  await open(page, program, "/cards/trip");
  await root(page, "行程").getByRole("button", { name: "任务流操作" }).click();
  await expect(item(page, /并入另一条/)).toContainText("没有别的任务流");
});

test("详情-21 左右滚动时节点不动；窄屏上在任务上面", async ({ page, program }) => {
  await page.setViewportSize({ width: 800, height: 900 });
  await open(page, program);
  const head = root(page, "开发上线");
  const scroll = lane(page, "开发上线").locator("[data-flow-scroll]");
  const before = (await head.boundingBox())!;
  await scroll.evaluate((el) => (el.scrollLeft = 200));
  await expect.poll(() => scroll.evaluate((el) => el.scrollLeft)).toBeGreaterThan(100);
  expect((await head.boundingBox())!.x).toBe(before.x);
  await page.setViewportSize({ width: 390, height: 800 });
  const [above, map] = [(await head.boundingBox())!, (await scroll.boundingBox())!];
  expect(above.y + above.height).toBeLessThanOrEqual(map.y);
});

test("抽屉-11 抽屉-12 所在的任务流：连在一起的一起单独成一条；整条都连着时说明原因", async ({ page, program }) => {
  await open(page, program, "/cards/blog?task=test");
  const own = drawer(page).getByRole("region", { name: "所在的任务流" });
  await expect(own.getByRole("button", { name: "单独成一条", exact: true })).toBeDisabled();
  await expect(own).toContainText("先断开前一步或后一步");
  const cut = (name: string) => drawer(page).getByRole("region", { name: "前一步" }).locator("div", { has: page.getByRole("button", { name }) }).last().getByRole("button", { name: "断开" }).click();
  await cut("写文章页模板");
  await expect(toast(page)).toContainText("已断开");
  await cut("选字体");
  await expect(toast(page)).toContainText("仍在这条任务流里");
  await expect(drawer(page).getByRole("region", { name: "前一步" })).toContainText("没有，直接挂在任务流下面");
  const before = program.read();
  await own.getByRole("button", { name: "单独成一条", exact: true }).click();
  const form = dialog(page, "单独成一条任务流");
  await expect(form.getByRole("textbox", { name: "任务流名称" })).toHaveValue("整体测试");
  await expect(form).toContainText("只有“整体测试”移过去");
  await form.getByRole("textbox", { name: "任务流名称" }).fill("上线前");
  await form.getByRole("button", { name: "确定" }).click();
  await expect(page.getByRole("region", { name: "上线前" })).toBeVisible();
  await undo(page);
  expect(program.read()).toEqual(before);
});

test("详情-29 四种状态的任务，底色和竖条都不一样；已完成的没有阴影，名称更浅", async ({ page, program }) => {
  await open(page, program);
  await page.getByRole("button", { name: /^显示已完成/ }).first().click();
  const looks = await page.locator('[data-kind="node"]').evaluateAll((all) =>
    all.map((el) => {
      const [box, bar, title] = [getComputedStyle(el), getComputedStyle(el, "::before"), getComputedStyle(el.querySelector("button")!)];
      return { status: el.getAttribute("data-status")!, bg: box.backgroundColor, line: box.borderTopColor, bar: `${bar.backgroundColor} ${bar.borderTopWidth}`, shadow: box.boxShadow, title: title.color };
    }),
  );
  const of = (status: string) => looks.find((look) => look.status === status)!;
  const four = ["todo", "in_progress", "paused", "done"].map(of);
  for (const part of ["bg", "line", "bar"] as const) expect(new Set(four.map((look) => look[part])).size, part).toBe(4);
  expect(of("done").shadow).toBe("none");
  expect(of("done").title).not.toBe(of("todo").title);
});

test("详情-18 竖线完整，没有被滚动区域切掉；粗细和先后的线一样，和节点接得上", async ({ page, program }) => {
  await open(page, program);
  for (const name of ["开发上线", "推广"]) {
    const { left, edge, belong, order, joint } = await lane(page, name).evaluate((el) => {
      const path = el.querySelector<SVGPathElement>('[data-belong="side"] path')!;
      const width = (target: Element | null) => target && getComputedStyle(target).strokeWidth;
      const scroll = el.querySelector("[data-flow-scroll]")!.getBoundingClientRect();
      const node = el.querySelector("[data-flow-node]")!;
      return {
        left: path.getBoundingClientRect().left - parseFloat(width(path)!) / 2,
        edge: scroll.left,
        belong: width(path),
        order: width(el.querySelector("svg g:not([data-belong]) path")),
        joint: node.getBoundingClientRect().right + parseFloat(getComputedStyle(node, "::after").width),
      };
    });
    expect(left, name).toBeGreaterThanOrEqual(edge);
    expect(joint, name).toBeCloseTo(edge, 0);
    if (order) expect(belong, name).toBe(order);
  }
});
