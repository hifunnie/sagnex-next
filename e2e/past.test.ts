import { expect, type Locator, type Page } from "@playwright/test";
import { test } from "./program.ts";

test.use({ seed: "detail" });

const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: true });
/** 图上的任务。名称后面跟着当时的状态 */
const node = (page: Page, title: string) => page.getByRole("group", { name: "当时的任务" }).getByRole("button", { name: new RegExp(`^${title}，`) });
const slider = (page: Page) => page.getByRole("slider", { name: "时间" });
const player = (page: Page) => page.getByRole("group", { name: "播放" });
const tally = (page: Page) => page.getByRole("list", { name: "当时的数量" }).getByRole("listitem");
/** 看得见的字幕，从上到下。最上面那行正在淡出，不算 */
const lines = (page: Page) => page.locator('[data-row="2"], [data-row="1"], [data-row="0"]');
const history = (page: Page) => page.getByRole("dialog", { name: "发生过的事" });
const picture = (page: Page) => page.locator("canvas").evaluate((el: HTMLCanvasElement) => el.toDataURL());
const middle = async (target: Locator) => {
  const { x, y, width, height } = (await target.boundingBox())!;
  return { x: x + width / 2, y: y + height / 2 };
};
const seek = (page: Page, time: string) => slider(page).fill(String(Date.parse(time)));

test.beforeEach(async ({ page, program }) => {
  await page.goto(`${program.url}/past`);
  await expect(node(page, "写文章页模板")).toHaveCount(1);
});

test("过去-1 有任务的卡片都在，包括已归档的卡片和任务流；没有任务的不在", async ({ page }) => {
  await expect(page.getByRole("group", { name: "当时的任务" }).getByRole("button")).toHaveCount(16);
  await expect(node(page, "选型号")).toHaveAccessibleName("选型号，进行中");
  await expect(node(page, "试用现成的")).toHaveCount(1);
  await button(page, "只看哪张卡片：所有卡片").click();
  const choices = await page.getByRole("menuitemradio").allTextContents();
  expect(choices.toSorted()).toEqual(["所有卡片", "搭建个人博客", "搬家整理", "春节去云南", "读书计划", "换新手机"].toSorted());
});

test("过去-2 过去-4 拖动时间时位置不变，状态是当时的", async ({ page }) => {
  const titles = ["写文章页模板", "联系搬家公司", "选型号"];
  const places = () => Promise.all(titles.map((title) => middle(node(page, title))));
  const before = await places();
  await seek(page, "2026-12-04T06:00:00.000Z");
  await expect(node(page, "写文章页模板")).toHaveAccessibleName("写文章页模板，待开始");
  await expect(node(page, "接上评论功能")).toHaveAccessibleName("接上评论功能，已暂停");
  await expect(player(page)).toContainText("2026-12-04");
  await expect(tally(page)).toHaveText(["进行中 2", "已暂停 1", "已完成 4/16"]);
  await seek(page, "2026-12-08T06:00:00.000Z");
  await expect(node(page, "写文章页模板")).toHaveAccessibleName("写文章页模板，进行中");
  expect(await places()).toEqual(before);
});

test("过去-3 正在进行的显示名称，其他的只是圆点", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  /** 任务右边一点的地方：展开成胶囊时有字，圆点时只有底色 */
  const inks = async (title: string) => {
    const { x, y } = await middle(node(page, title));
    return page.locator("canvas").evaluate(
      (el: HTMLCanvasElement, at) => {
        const box = el.getBoundingClientRect();
        const { data } = el.getContext("2d")!.getImageData(at.x - box.left - 10, at.y - box.top - 5, 40, 10);
        return data.filter((value, index) => index % 4 === 0 && value < 60).length;
      },
      { x, y },
    );
  };
  await expect.poll(() => inks("写文章页模板")).toBeGreaterThan(30);
  expect(await inks("整体测试")).toBe(0);
  await seek(page, "2026-12-04T06:00:00.000Z");
  await expect.poll(() => inks("写文章页模板")).toBe(0);
});

test("过去-5 打开时停在最新一天，点播放从头开始，走到最后停下", async ({ page }) => {
  await expect(player(page)).toContainText("2026-12-30");
  await button(page, "2x").click();
  await button(page, "播放").click();
  await expect(player(page)).toContainText(/2026-12-0[1-3]/);
  await button(page, "暂停").click();
  const stopped = await slider(page).inputValue();
  await page.waitForTimeout(200);
  expect(await slider(page).inputValue()).toBe(stopped);
  await seek(page, "2026-12-30T01:00:00.000Z");
  await button(page, "2x").click();
  await button(page, "播放").click();
  await expect(button(page, "播放")).toBeVisible();
  await expect(player(page)).toContainText("2026-12-30");
});

test("过去-6 过去-9 只看一张卡片时画面移过去，只数它的任务", async ({ page }) => {
  const before = await middle(node(page, "联系搬家公司"));
  await expect(tally(page)).toHaveText(["进行中 4", "已暂停 2", "已完成 4/16"]);
  await button(page, "只看哪张卡片：所有卡片").click();
  await page.getByRole("menuitemradio", { name: "搬家整理" }).click();
  await expect(tally(page)).toHaveText(["进行中 0", "已暂停 1", "已完成 0/2"]);
  await expect.poll(async () => Math.abs((await middle(node(page, "搬过去"))).x - 640)).toBeLessThan(120);
  expect(await middle(node(page, "联系搬家公司"))).not.toEqual(before);
  await page.getByRole("navigation").getByRole("button", { name: "全部" }).click();
  await page.goBack();
  await expect(button(page, "只看哪张卡片：搬家整理")).toBeVisible();
});

test("过去-7 时间条下的小点；左右键一次走一天；窄屏只留播放、时间条和日期（通-4），小卡片不出界", async ({ page }) => {
  const marks = slider(page).locator("xpath=..").locator("i");
  await expect(marks).toHaveCount(3);
  await expect(page.locator('i[data-status="done"]')).toHaveCount(1);
  await slider(page).press("ArrowLeft");
  await expect(player(page)).toContainText("2026-12-29");
  await expect(slider(page)).toHaveAttribute("aria-valuetext", "2026-12-29");
  await page.setViewportSize({ width: 390, height: 800 });
  await expect(player(page).getByRole("button")).toHaveCount(1);
  await expect(tally(page).first()).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await node(page, "写文章页模板").press("Enter");
  const { x, width } = (await page.getByRole("dialog", { name: "写文章页模板" }).boundingBox())!;
  expect(x + width).toBeLessThanOrEqual(await page.evaluate(() => document.body.clientWidth - 8));
});

test("过去-5 过去-8 从头播放时，每件事都出现，一次多一行，每行看得见三件事的时间", async ({ page }) => {
  await lines(page).first().click();
  const total = await history(page).getByRole("listitem").count();
  await button(page, "2x").click();
  await page.evaluate(() => {
    const seen: Record<string, [from: number, to: number]> = {};
    let most = 0;
    let before = new Set<string>();
    const tick = (now: number) => {
      const shown = [...document.querySelectorAll('[data-row="2"], [data-row="1"], [data-row="0"]')].map((el) => el.textContent);
      most = Math.max(most, shown.filter((text) => !before.has(text)).length);
      if (shown.length > 0) before = new Set(shown);
      for (const text of shown) (seen[text] ??= [now, now])[1] = now;
      Object.assign(window, { seen, most });
      requestAnimationFrame(tick);
    };
    document.querySelector<HTMLElement>('[aria-label="播放"] button')!.click();
    setTimeout(() => requestAnimationFrame(tick), 60);
  });
  await expect(button(page, "播放")).toBeVisible({ timeout: 13_000 });
  const { seen, most } = await page.evaluate(() => {
    const { seen, most } = window as unknown as { seen: Record<string, [number, number]>; most: number };
    return { seen, most };
  });
  expect(Object.keys(seen)).toHaveLength(total);
  expect(most).toBe(1);
  // 2 倍速时每件半秒，三行一共 1.5 秒；最后两件停在那里，不用看。
  const kept = Object.values(seen).slice(0, -2).map(([from, to]) => to - from);
  expect(Math.min(...kept)).toBeGreaterThan(1300);
});

test("过去-8 滚动字幕三行，新的在最下面；第一件事之前没有；窄屏两行（通-4）；只看一张卡片时只说它的事", async ({ page }) => {
  await seek(page, "2026-12-06T08:00:00.000Z");
  await expect(lines(page)).toHaveCount(3);
  await expect(lines(page).last()).toHaveText("12-06暂停联系搬家公司等房东确认");
  await expect(lines(page).first()).toContainText("12-05");
  await seek(page, "2026-12-07T08:00:00.000Z");
  await expect(lines(page).last()).toContainText("联系搬家公司");
  await seek(page, "2026-12-01T00:00:00.000Z");
  await expect(lines(page)).toHaveCount(0);
  await seek(page, "2026-12-06T08:00:00.000Z");
  await page.setViewportSize({ width: 390, height: 800 });
  await expect(page.locator('[data-row="2"]')).toHaveCSS("opacity", "0");
  await expect(page.locator('[data-row="1"]')).toHaveCSS("opacity", "0.75");
  await page.setViewportSize({ width: 1280, height: 900 });
  await button(page, "只看哪张卡片：所有卡片").click();
  await page.getByRole("menuitemradio", { name: "搬家整理" }).click();
  await expect(lines(page)).toHaveText(["12-06暂停联系搬家公司等房东确认"]);
});

test("过去-11 点字幕暂停并展开全部记录，点一条跳到那一刻，画面避开列表", async ({ page }) => {
  await button(page, "播放").click();
  await expect(lines(page).first()).toBeVisible();
  await lines(page).last().click();
  await expect(button(page, "播放")).toBeVisible();
  const rows = history(page).getByRole("listitem").getByRole("button");
  const days = (await rows.allTextContents()).map((text) => text.slice(0, 5));
  expect(days).toEqual(days.toSorted());
  await expect(history(page).locator('[aria-current="true"]')).toBeInViewport();
  await rows.filter({ hasText: "联系搬家公司" }).click();
  await expect(player(page)).toContainText("2026-12-06");
  await expect(lines(page).last()).toContainText("联系搬家公司");
  await expect(rows.filter({ hasText: "联系搬家公司" })).toHaveAttribute("aria-current", "true");
  await expect(node(page, "联系搬家公司")).toHaveAccessibleName("联系搬家公司，已暂停");
  const panel = (await history(page).boundingBox())!;
  await expect
    .poll(async () => {
      const { x, y } = await middle(node(page, "联系搬家公司"));
      return y < panel.y || x < panel.x || x > panel.x + panel.width;
    })
    .toBe(true);
  await rows.first().click();
  await expect(lines(page)).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(history(page)).toHaveCount(0);
});

test("动-8 字幕说到的任务外面有一圈光", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await seek(page, "2026-12-06T08:00:00.000Z");
  /** 暂停的圆点外面一圈，有没有琥珀色 */
  const ring = async () => {
    const { x, y } = await middle(node(page, "联系搬家公司"));
    return page.locator("canvas").evaluate(
      (el: HTMLCanvasElement, at) => {
        const box = el.getBoundingClientRect();
        const { data } = el.getContext("2d")!.getImageData(at.x - box.left - 15, at.y - box.top, 6, 1);
        return Math.max(...[0, 1, 2, 3, 4, 5].map((index) => data[index * 4]! - data[index * 4 + 2]!));
      },
      { x, y },
    );
  };
  await expect.poll(ring).toBeGreaterThan(60);
  await seek(page, "2026-12-04T08:00:00.000Z");
  await expect.poll(ring).toBeLessThan(30);
});

test("过去-9 可以拖动、滚轮缩放，看全部时回到原来的样子", async ({ page }) => {
  const target = node(page, "写文章页模板");
  const start = await middle(target);
  await page.mouse.move(640, 640);
  await page.mouse.down();
  await page.mouse.move(700, 660, { steps: 4 });
  await page.mouse.up();
  const moved = await middle(target);
  expect(moved.x - start.x).toBeCloseTo(60);
  expect(moved.y - start.y).toBeCloseTo(20);
  const [a, b] = [await middle(target), await middle(node(page, "选型号"))];
  await page.mouse.wheel(0, -300);
  await expect.poll(async () => Math.abs((await middle(node(page, "选型号"))).x - (await middle(target)).x)).toBeGreaterThan(Math.abs(b.x - a.x) * 1.3);
  await button(page, "看全部").click();
  await expect.poll(async () => Math.abs((await middle(target)).x - start.x)).toBeLessThan(1);
});

test("过去-10 点任务会暂停播放，只显示截至当时的事，可以去原卡片", async ({ page }) => {
  await seek(page, "2026-12-05T03:30:00.000Z");
  const { x, y } = await middle(node(page, "写文章页模板"));
  await page.mouse.click(x, y);
  const card = page.getByRole("dialog", { name: "写文章页模板" });
  await expect(card).toContainText("搭建个人博客 · 截至 2026-12-05");
  await expect(card).toContainText("首页定稿了，可以开始");
  await expect(card.getByRole("listitem")).toHaveText([/目录以后再加/]);
  await page.keyboard.press("Escape");
  await expect(card).toHaveCount(0);
  await button(page, "播放").click();
  await expect(button(page, "暂停")).toBeVisible();
  await page.mouse.click(x, y);
  await expect(card).toBeVisible();
  await expect(button(page, "播放")).toBeVisible();
  await card.getByRole("button", { name: "去原卡片看" }).click();
  await expect(page).toHaveURL(/\/cards\/blog\?task=page$/);
  await button(page, "返回").click();
  await expect(player(page)).toContainText("2026-12-30");
  await node(page, "整体测试").press("Enter");
  await expect(page.getByRole("dialog", { name: "整体测试" })).toContainText("还没有开始");
});

test("动-2 停着时，正在做的仍在慢慢呼吸；减少动画时完全不动（通-2）", async ({ page }) => {
  const first = await picture(page);
  await expect.poll(() => picture(page)).not.toBe(first);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.waitForTimeout(200);
  const still = await picture(page);
  await page.waitForTimeout(400);
  expect(await picture(page)).toBe(still);
});

test("动-6 那时还没有的任务是虚线圆点，可以隐藏", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await seek(page, "2026-12-01T00:30:00.000Z");
  await expect(node(page, "整体测试")).toHaveAccessibleName("整体测试，那时还没有");
  await page.waitForTimeout(100);
  const withFuture = await picture(page);
  await button(page, "全貌").click();
  await expect(button(page, "全貌")).toHaveAttribute("aria-pressed", "false");
  await expect.poll(() => picture(page)).not.toBe(withFuture);
});

test("补-3 本月、近三个月、今年、全部，默认近三个月", async ({ page }) => {
  const ranges = page.getByRole("group", { name: "时间范围" });
  await expect(ranges.getByRole("button")).toHaveText(["本月", "近三个月", "今年", "全部"]);
  await expect(ranges.getByRole("button", { pressed: true })).toHaveText("近三个月");
  await ranges.getByRole("button", { name: "全部" }).click();
  await expect(ranges.getByRole("button", { pressed: true })).toHaveText("全部");
});

test("通-6 播放时每秒 50 帧以上", async ({ page }) => {
  await button(page, "2x").click();
  await button(page, "播放").click();
  const middleFrame = await page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        const gaps: number[] = [];
        let last = performance.now();
        const tick = (now: number) => {
          gaps.push(now - last);
          last = now;
          if (gaps.length < 90) requestAnimationFrame(tick);
          else resolve(gaps.sort((a, b) => a - b)[45] ?? 0);
        };
        requestAnimationFrame(tick);
      }),
  );
  // 几项检查同时在跑，看中间值，不看偶尔的一帧。
  expect(middleFrame).toBeLessThan(20);
});
