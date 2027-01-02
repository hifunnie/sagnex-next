import { expect, type Page } from "@playwright/test";
import { button, item } from "./card-page.ts";
import { test } from "./program.ts";

test.use({ seed: "detail" });

const node = (page: Page, id: string) => page.locator(`[data-node="${id}"]`);
const map = (page: Page) => page.getByRole("group", { name: "关系图" });
const at = async (page: Page, id: string) => (await node(page, id).boundingBox())!;
const drag = async (page: Page, id: string, x: number, y: number) => {
  const from = await at(page, id);
  await page.mouse.move(from.x + 100, from.y + 20);
  await page.mouse.down();
  await page.mouse.move(from.x + 100 + x, from.y + 20 + y, { steps: 5 });
  await page.mouse.up();
};

test.beforeEach(async ({ page, program }) => {
  await page.goto(`${program.url}/all`);
  await page.getByRole("search").getByRole("button", { name: "关系图" }).click();
  await expect(map(page).getByRole("article")).toHaveCount(3);
});

test("关系图-1 有关联的在图里，没有的在下面；换了筛选跟着变", async ({ page }) => {
  const alone = page.getByRole("region", { name: "和别的卡片没有关联" });
  await expect(alone.getByRole("article")).toHaveCount(1);
  await expect(alone).toContainText("搬家整理");
  await page.getByRole("search").getByRole("textbox").fill("计划");
  // “读书计划”还在，和它有关联的那张不符合条件，变淡。
  await expect(alone).toHaveCount(0);
  await expect(map(page).getByRole("article")).toHaveCount(2);
  await expect(node(page, "read")).not.toHaveAttribute("data-look");
  await expect(node(page, "blog")).toHaveAttribute("data-look", "quiet");
});

test("关系图-2 两张卡片之间只有一条线，线不会动", async ({ page }) => {
  const lines = map(page).locator("svg[data-edge]");
  await expect(lines).toHaveCount(2);
  for (const line of await lines.all()) {
    expect(await line.evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
  }
});

test("关系图-6 关联的另一张归档了，线还在，变淡并写“已归档”，鼠标停上去恢复清楚", async ({ page, program }) => {
  const done = await page.request.post(`${program.url}/api/commands/set-archived`, { headers: { origin: program.url }, data: { type: "card", id: "read", archived: true } });
  expect(done.ok(), await done.text()).toBe(true);
  await expect(node(page, "read")).toHaveAttribute("data-look", "quiet");
  await expect(node(page, "read")).toContainText("已归档");
  await expect(map(page).locator("svg[data-edge]")).toHaveCount(2);
  await expect(page.getByText("另有 1 张不符合筛选、但有关联")).toBeVisible();
  const clear = () =>
    node(page, "read").getByRole("article").first().evaluate((el) => {
      let least = 1;
      for (let at: Element | null = el; at && !at.hasAttribute("data-node"); at = at.parentElement) least = Math.min(least, Number(getComputedStyle(at).opacity));
      return least;
    });
  await expect.poll(clear).toBeLessThan(0.7);
  await node(page, "read").hover();
  await expect.poll(clear).toBe(1);
});

test("关系图-7 没有外框和底纹，图多高就占多高，不用上下滚动图", async ({ page }) => {
  const look = await map(page).evaluate((el) => {
    const { borderStyle, backgroundImage } = getComputedStyle(el);
    return [borderStyle, backgroundImage, el.scrollHeight - el.clientHeight, el.scrollWidth - el.clientWidth];
  });
  expect(look).toEqual(["none", "none", 0, 0]);
});

test("关系图-3 停留时显示和“全部”里一样的卡片，突出有关的，其他变淡，不挡住有关的卡片", async ({ page }) => {
  await node(page, "read").hover();
  const preview = page.getByRole("dialog", { name: "读书计划" });
  await expect(preview).toContainText("1 条任务流1 个关联12-01 动过");
  await expect(node(page, "trip")).toHaveAttribute("data-look", "dim");
  await expect(node(page, "blog")).toHaveAttribute("data-look", "on");
  const [shown, related] = [(await preview.boundingBox())!, await at(page, "blog")];
  const apart = shown.x >= related.x + related.width || related.x >= shown.x + shown.width || shown.y >= related.y + related.height || related.y >= shown.y + shown.height;
  expect(apart).toBe(true);
  await page.mouse.move(5, 5);
  await expect(preview).toHaveCount(0);
});

test("件-15 预览移上去保持，移开消失；点空白处固定，别处不弹新的，点别处或 Esc 收起；点名称打开详情", async ({ page }) => {
  const preview = (name: string) => page.getByRole("dialog", { name });
  const read = preview("读书计划");
  const blank = async () => {
    const { x, y } = (await read.boundingBox())!;
    return { x: x + 12, y: y + 60 };
  };
  await node(page, "read").hover();
  await expect(read).toBeVisible();
  const inside = await blank();
  await page.mouse.move(inside.x, inside.y, { steps: 3 });
  await page.waitForTimeout(600);
  await expect(read).toBeVisible();
  await page.mouse.move(5, 5);
  await expect(read).toHaveCount(0);

  await node(page, "read").hover();
  await expect(read).toBeVisible();
  await page.mouse.move(inside.x, inside.y, { steps: 3 });
  await page.mouse.click(inside.x, inside.y);
  await expect(page).toHaveURL(/\/all$/);
  await node(page, "trip").hover();
  await page.waitForTimeout(600);
  await expect(read).toBeVisible();
  await expect(preview("春节去云南")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(read).toHaveCount(0);

  await node(page, "read").hover();
  await expect(read).toBeVisible();
  await page.mouse.move(inside.x, inside.y, { steps: 3 });
  await page.mouse.click(inside.x, inside.y);
  await page.mouse.click(5, 300);
  await expect(read).toHaveCount(0);
  await node(page, "read").hover();
  await read.getByRole("button", { name: "读书计划" }).click();
  await expect(page).toHaveURL(/\/cards\/read$/);
});

test("件-15 拖动卡片时预览收起", async ({ page }) => {
  await node(page, "trip").hover();
  await expect(page.getByRole("dialog", { name: "春节去云南" })).toBeVisible();
  const { x, y } = await at(page, "trip");
  await page.mouse.move(x + 100, y + 20);
  await page.mouse.down();
  await page.mouse.move(x + 130, y + 50, { steps: 4 });
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.mouse.up();
});

test("关系图-4 点线列出是哪几项有关，点一项打开它；点卡片进详情", async ({ page }) => {
  await button(page, /搭建个人博客.*读书计划.*1 个关联/).focus();
  await page.keyboard.press("Enter");
  await expect(item(page, /写文章页模板 — 读《百年孤独》/)).toContainText("写书评");
  await item(page, /写文章页模板/).click();
  await expect(page).toHaveURL(/\/cards\/blog\?task=page$/);
  await page.goBack();
  const [from, to] = [await at(page, "blog"), await at(page, "read")];
  const middle = await button(page, /搭建个人博客.*读书计划.*1 个关联/).boundingBox();
  expect(from.x === to.x && from.y === to.y).toBe(false);
  await page.mouse.click(middle!.x + middle!.width / 2, middle!.y + middle!.height / 2);
  await expect(item(page, /写文章页模板/)).toBeVisible();
  await page.keyboard.press("Escape");
  await node(page, "trip").getByRole("button").first().click();
  await expect(page).toHaveURL(/\/cards\/trip$/);
});

test("关系图-5 拖动后停在新位置，不算点击，也盖不住别的卡片；可以重新排布", async ({ page }) => {
  const before = await at(page, "trip");
  await expect(button(page, "重新排布")).toHaveCount(0);
  await drag(page, "trip", 60, 90);
  await expect(page).toHaveURL(/\/all$/);
  const after = await at(page, "trip");
  expect([after.x - before.x, after.y - before.y].map(Math.round)).not.toEqual([0, 0]);
  const target = await at(page, "read");
  const now = await at(page, "trip");
  await drag(page, "trip", target.x - now.x + 10, target.y - now.y + 6);
  const dropped = await at(page, "trip");
  expect(Math.abs(dropped.x - target.x) >= 200 || Math.abs(dropped.y - target.y) >= 74).toBe(true);
  expect(await at(page, "read")).toEqual(target);
  await button(page, "重新排布").click();
  expect(await at(page, "trip")).toEqual(before);
});

test("关系图-5 通-3 四种宽度都不重叠，网页不左右滚动", async ({ page }) => {
  for (const width of [390, 768, 1280, 1920]) {
    await page.setViewportSize({ width, height: 850 });
    await expect(map(page).getByRole("article")).toHaveCount(3);
    // 窗口变化后要等它重新排好，三张卡片的位置一次读完。
    await expect(async () => {
      const spots = await page.locator("[data-node]").evaluateAll((all) => all.map((el) => el.getBoundingClientRect().toJSON() as DOMRect));
      expect(spots).toHaveLength(3);
      for (const [i, a] of spots.entries()) {
        for (const b of spots.slice(i + 1)) expect(Math.abs(a.x - b.x) >= 200 || Math.abs(a.y - b.y) >= 74).toBe(true);
      }
    }).toPass({ timeout: 2000 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  }
});
