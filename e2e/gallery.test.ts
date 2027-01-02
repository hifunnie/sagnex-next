import { expect, type Locator, type Page, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.goto("/gallery");
  await expect(page.getByRole("heading", { name: "样式总览" })).toBeVisible();
});

const section = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
const floating = (page: Page) => section(page, "列表、弹窗和提示");
const panel = (page: Page, name: string) => page.getByRole("dialog", { name, exact: true });
const styleOf = (target: Locator, property: string) => target.evaluate((el, name) => getComputedStyle(el).getPropertyValue(name), property);
const cards = (page: Page, where: string, name: string) => page.getByTestId(`${where}-cards`).getByRole("article").filter({ hasText: name });

/** 伸到任务块外面的文字。“+”没有文字，本来就伸出一半。 */
const overflowing = (page: Page) =>
  page.locator("[data-kind]").evaluateAll((blocks) =>
    blocks.flatMap((block) => {
      const edge = block.getBoundingClientRect();
      const inside = [...block.querySelectorAll("*")].map((el) => ({ text: el.textContent, box: el.getBoundingClientRect() }));
      return inside.filter(({ text, box }) => text !== "" && (box.right > edge.right + 1 || box.bottom > edge.bottom + 1 || box.left < edge.left - 1)).map(({ text }) => text);
    }),
  );

async function openMenu(page: Page) {
  await floating(page).getByRole("button", { name: "任务操作" }).click();
  await expect(panel(page, "任务操作")).toBeVisible();
}

test("样-2 同一张卡片在聚焦、全部、关系图里底色一样", async ({ page }) => {
  for (const name of ["搭建个人博客", "搬家整理"]) {
    const looks = [];
    for (const where of ["focus", "overview", "graph"]) {
      const card = cards(page, where, name);
      looks.push([await styleOf(card, "background-image"), await styleOf(card, "border-top-color")].join());
    }
    expect(looks[0]).toContain("gradient");
    expect(new Set(looks).size).toBe(1);
  }
  const all = page.getByTestId("overview-cards").getByRole("article");
  await expect(all).toHaveCount(6);
});

test("样-3 状态固定搭配符号、颜色和文字", async ({ page }) => {
  const sample = section(page, "四种状态");
  const shapes = [];
  for (const [status, text, ink] of [
    ["todo", "待开始", "rgb(70, 90, 100)"],
    ["in_progress", "进行中", "rgb(12, 95, 66)"],
    ["paused", "已暂停", "rgb(146, 73, 8)"],
    ["done", "已完成", "rgb(53, 99, 80)"],
  ] as const) {
    const chip = sample.locator(`span[data-status="${status}"]`);
    await expect(chip).toHaveText(text);
    expect(await styleOf(chip, "color")).toBe(ink);
    shapes.push(await chip.locator("svg").innerHTML());
  }
  expect(new Set(shapes).size).toBe(4);
});

test("样-4 聚焦卡片里只有一个任务显示文字，其他的停留时才提示名称", async ({ page }) => {
  const card = cards(page, "focus", "搬家整理");
  await expect(card.getByText("联系搬家公司")).toBeVisible();
  for (const name of ["清理不要的东西", "打包书籍", "搬过去", "退旧房子"]) await expect(card.getByText(name)).toHaveCount(0);
  await card.getByRole("button", { name: "打包书籍 · 已完成" }).hover();
  await expect(page.getByText("打包书籍 · 已完成", { exact: true })).toBeVisible();
});

test("样-5 件-3 页面里没有浏览器自带的下拉框和日期框，选择框点开是统一的列表", async ({ page }) => {
  await expect(page.locator("select, input[type=date], datalist")).toHaveCount(0);
  const picker = section(page, "选择").getByRole("button", { name: "排序：按优先级" });
  await picker.click();
  await panel(page, "排序").getByRole("menuitemradio", { name: "按最近动过" }).click();
  await expect(panel(page, "排序")).toBeHidden();
  await expect(section(page, "选择").getByRole("button", { name: "排序：按最近动过" })).toBeFocused();
});

test("样-6 页面上的文字都不小于 12", async ({ page }) => {
  const small = await page.locator("main *").evaluateAll((all) =>
    all.filter((el) => el.textContent !== "" && el.children.length === 0 && parseFloat(getComputedStyle(el).fontSize) < 12).map((el) => el.textContent),
  );
  expect(small).toEqual([]);
});

test("样-7 总览页列出全部公用零件", async ({ page }) => {
  for (const name of ["卡片", "任务和任务流", "详情和抽屉", "查找和关系图", "列表、弹窗和提示", "设置用的零件", "按钮", "选择", "输入", "颜色", "字号", "四种状态", "截止、优先级和标签", "图标"]) {
    await expect(section(page, name)).toBeVisible();
  }
});

test("件-1 按钮有主要、普通、已打开、危险几种，高 34，小号 28", async ({ page }) => {
  const button = (name: string) => section(page, "按钮").getByRole("button", { name, exact: true });
  const looks = [];
  for (const name of ["新建", "普通", "显示已完成", "删除"]) {
    expect((await button(name).boundingBox())?.height).toBe(34);
    looks.push([await styleOf(button(name), "background-color"), await styleOf(button(name), "color")].join());
  }
  expect(new Set(looks).size).toBe(4);
  expect((await button("小号").boundingBox())?.height).toBe(28);
});

test("件-2 分段切换一直看得见，点一下就换", async ({ page }) => {
  const status = section(page, "选择").getByRole("group", { name: "状态" });
  await status.getByRole("button", { name: "已暂停" }).click();
  await expect(status.getByRole("button", { pressed: true })).toHaveText("已暂停");
});

test("件-4 列表有标题条，危险操作标红并隔开，不能用的写明原因", async ({ page }) => {
  await openMenu(page);
  const list = panel(page, "任务操作");
  await expect(list.getByText("任务操作", { exact: true })).toBeVisible();
  const danger = list.getByRole("menuitem", { name: "删除任务" });
  expect(await styleOf(danger, "color")).toBe("rgb(178, 51, 40)");
  expect(await styleOf(list.getByRole("group").last(), "border-top-width")).toBe("1px");
  const off = list.getByRole("menuitem", { name: "一起恢复" });
  await expect(off).toContainText("没有一起暂停过的任务");
  await off.click({ force: true });
  await expect(list).toBeVisible();
  expect(await danger.evaluate((el) => (el as HTMLElement).offsetHeight)).toBeGreaterThanOrEqual(36);
});

test("件-5 列表上方可以搜索", async ({ page }) => {
  await floating(page).getByRole("button", { name: "选择任务" }).click();
  const list = panel(page, "选择任务");
  await expect(list.getByRole("textbox")).toBeFocused();
  await page.keyboard.type("宽带");
  await expect(list.getByRole("menuitem")).toHaveCount(1);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status")).toContainText("办新的宽带");
});

test("件-6 多选列表点一下不关闭，可以连着选", async ({ page }) => {
  await floating(page).getByRole("button", { name: /^标签/ }).click();
  const list = panel(page, "标签");
  await list.getByRole("menuitemcheckbox", { name: "工作" }).click();
  await list.getByRole("menuitemcheckbox", { name: "健康" }).click();
  await expect(list.getByRole("menuitemcheckbox", { checked: true })).toHaveCount(3);
});

test("件-7 日历可以换月、选日期、清除", async ({ page }) => {
  const field = section(page, "选择").getByRole("button", { name: /^截止日期/ });
  await field.click();
  const calendar = panel(page, "截止日期");
  await expect(calendar).toContainText("2027 年 1 月");
  await calendar.getByRole("button", { name: "下个月" }).click();
  await calendar.getByRole("button", { name: "2027-02-14" }).click();
  await expect(field).toContainText("2027-02-14");
  await field.click();
  for (const name of ["今天", "明天", "一周后"]) await expect(calendar.getByRole("button", { name })).toBeVisible();
  await calendar.getByRole("button", { name: "清除" }).click();
  await expect(field).toContainText("没有");
});

test("件-8 弹窗点外面或按 Esc 关闭，在里面选文字拖到外面不关", async ({ page }) => {
  const open = floating(page).getByRole("button", { name: "打开弹窗" });
  await open.click();
  const dialog = panel(page, "删除任务");
  const box = await dialog.boundingBox();
  if (!box) throw new Error("弹窗没有打开");
  await page.mouse.move(box.x + 100, box.y + 100);
  await page.mouse.down();
  await page.mouse.move(10, 10);
  await page.mouse.up();
  await expect(dialog).toBeVisible();
  await page.mouse.click(10, 10);
  await expect(dialog).toBeHidden();
  await open.click();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(open).toBeFocused();
});

test("件-9 底部提示带撤销，弹窗打开时也点得到", async ({ page }) => {
  await floating(page).getByRole("button", { name: "带撤销的提示" }).click();
  await page.getByRole("status").getByRole("button", { name: "撤销" }).click();
  await expect(page.getByRole("status")).toHaveText("已撤销");
  await floating(page).getByRole("button", { name: "打开弹窗" }).click();
  await page.getByRole("button", { name: "在弹窗里显示提示" }).click();
  await page.getByRole("status").getByRole("button", { name: "撤销" }).click();
  await expect(page.getByRole("status")).toHaveText("已撤销");
});

test("件-10 文字提示停留才出现，移开就消失", async ({ page }) => {
  const tip = page.getByText("设置", { exact: true });
  await expect(tip).toBeHidden();
  await section(page, "按钮").getByRole("button", { name: "设置" }).hover();
  await expect(tip).toBeVisible();
  await page.mouse.move(5, 5);
  await expect(tip).toBeHidden();
});

for (const width of [390, 768, 1280, 1920]) {
  test(`件-11 宽 ${width} 时浮层不超出屏幕，文字不出框，页面不能左右滚动`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    expect(await overflowing(page)).toEqual([]);
    const triggers = page.locator('main button[aria-controls]');
    const count = await triggers.count();
    expect(count).toBeGreaterThan(10);
    for (let index = 0; index < count; index += 1) {
      const trigger = triggers.nth(index);
      // “过去”的图由画布接收鼠标，点在那个位置就行。
      await trigger.click({ force: (await trigger.getAttribute("id"))?.startsWith("past-") ?? false });
      const box = await page.locator("[popover][role=dialog]:popover-open").boundingBox();
      if (!box) throw new Error("没有打开浮层");
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(await page.evaluate(() => document.body.clientWidth));
      expect(box.y + box.height).toBeLessThanOrEqual(700);
      await page.keyboard.press("Escape");
    }
  });
}

test("件-12 件-13 只开一个浮层；弹窗里的列表叠在上面，Esc 一层层关，回到原处", async ({ page }) => {
  await openMenu(page);
  await page.keyboard.press("Escape");
  await expect(floating(page).getByRole("button", { name: "任务操作" })).toBeFocused();
  await openMenu(page);
  await floating(page).getByRole("button", { name: /^标签/ }).click();
  await expect(panel(page, "任务操作")).toBeHidden();
  await expect(panel(page, "标签")).toBeVisible();
  await page.keyboard.press("Escape");

  await floating(page).getByRole("button", { name: "打开弹窗" }).click();
  const dialog = panel(page, "删除任务");
  const inner = dialog.getByRole("button", { name: /^标签/ });
  await inner.click();
  await expect(panel(page, "标签")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panel(page, "标签")).toBeHidden();
  await expect(dialog).toBeVisible();
  await expect(inner).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});

test("件-14 上下键选择，回车确认；正在打拼音时不触发", async ({ page }) => {
  await section(page, "选择").getByRole("button", { name: /^排序/ }).click();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(section(page, "选择").getByRole("button", { name: "排序：按最早的截止" })).toBeVisible();

  await floating(page).getByRole("button", { name: "选择任务" }).click();
  const list = panel(page, "选择任务");
  const search = list.getByRole("textbox");
  await search.fill("搬");
  for (const key of ["Enter", "Escape"]) {
    await search.evaluate((el, name) => el.dispatchEvent(new KeyboardEvent("keydown", { key: name, isComposing: true, bubbles: true, cancelable: true })), key);
  }
  await expect(list).toBeVisible();
  await expect(page.getByRole("status")).toHaveCount(0);
});

test("通-2 电脑设置了减少动画，或在程序里选了，动画都关掉", async ({ page }) => {
  const button = section(page, "按钮").getByRole("button", { name: "普通" });
  expect(await styleOf(button, "transition-duration")).toContain("0.15s");
  await page.getByRole("switch", { name: "减少动画" }).click();
  expect(await styleOf(button, "transition-duration")).toMatch(/^0s(, 0s)*$/);
  await page.getByRole("switch", { name: "减少动画" }).click();
  expect(await styleOf(button, "transition-duration")).toContain("0.15s");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect.poll(() => styleOf(button, "transition-duration")).toMatch(/^0s(, 0s)*$/);
  await openMenu(page);
});

test("打开页面没有报错", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
  page.on("pageerror", (error) => errors.push(error.message));
  await page.reload();
  await expect(section(page, "图标")).toBeVisible();
  expect(errors).toEqual([]);
});

test("关系图-2 关系图-6 线都一样细，2 个以上写数字；不符合筛选的变淡", async ({ page }) => {
  const map = section(page, "查找和关系图").getByRole("group", { name: "关系图" });
  const lines = map.locator("svg[data-edge]");
  await expect(lines).toHaveCount(4);
  const looks = await lines.evaluateAll((all) => all.map((el) => getComputedStyle(el)).map((style) => [style.strokeWidth, style.strokeDasharray]));
  expect(new Set(looks.map(String)).size).toBe(1);
  await expect(map.getByRole("button", { name: /个关联$/ })).toHaveText(["", "2", "4", ""]);
  await expect(map.locator('[data-node][data-look="quiet"]')).toHaveCount(1);
});

test("件-8 弹窗后面只变暗，不模糊", async ({ page }) => {
  await floating(page).getByRole("button", { name: "打开弹窗" }).click();
  expect(await panel(page, "删除任务").evaluate((el) => getComputedStyle(el, "::backdrop").backdropFilter)).toBe("none");
});
