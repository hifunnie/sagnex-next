import { expect } from "@playwright/test";
import { button, history, lines, middle, node, picture, player, seek, slider } from "./past-page.ts";
import { test } from "./program.ts";

test.use({ seed: "detail" });

test.beforeEach(async ({ page, program }) => {
  await page.goto(`${program.url}/past`);
  await expect(node(page, "写文章页模板")).toHaveCount(1);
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
  await expect(page.locator('[data-row="1"]')).toHaveCSS("opacity", "0.6");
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
  /** 名称胶囊左边外面一圈，有没有琥珀色 */
  const ring = async () => {
    const { x, y } = await middle(node(page, "联系搬家公司"));
    return page.locator("canvas").evaluate(
      (el: HTMLCanvasElement, at) => {
        const box = el.getBoundingClientRect();
        const { data } = el.getContext("2d")!.getImageData(at.x - box.left - 74, at.y - box.top, 20, 1);
        return Math.max(...Array.from({ length: 20 }, (_, index) => data[index * 4]! - data[index * 4 + 2]!));
      },
      { x, y },
    );
  };
  await expect.poll(ring).toBeGreaterThan(60);
  await seek(page, "2026-12-04T08:00:00.000Z");
  await expect.poll(ring).toBeLessThan(30);
});

test("过去-10 鼠标停一下显示小卡片，移开收起；点一下固定住；播放时先停住，移开接着放", async ({ page }) => {
  const small = (title: string) => page.getByRole("dialog", { name: title });
  const { x, y } = await middle(node(page, "写文章页模板"));
  await page.mouse.move(x, y);
  await expect(small("写文章页模板")).toBeVisible();
  await page.mouse.move(x, y - 60);
  await expect(small("写文章页模板")).toHaveCount(0);
  // 从任务移到小卡片上，不收起；换到旁边的任务，直接换一张。
  await page.mouse.move(x, y);
  await expect(small("写文章页模板")).toBeVisible();
  const next = await middle(node(page, "整体测试"));
  await page.mouse.move(next.x, next.y);
  await expect(small("整体测试")).toBeVisible();
  await expect(small("写文章页模板")).toHaveCount(0);
  const panel = (await small("整体测试").boundingBox())!;
  await page.mouse.move(panel.x + 20, panel.y + 20, { steps: 3 });
  await page.waitForTimeout(600);
  await expect(small("整体测试")).toBeVisible();
  await page.mouse.move(5, 300);
  await expect(small("整体测试")).toHaveCount(0);

  await button(page, "播放").click();
  // 那时还没有的任务不显示（过去-14），等它出现再指上去。
  await expect(node(page, "写文章页模板")).not.toHaveAccessibleName(/那时还没有/);
  // 名称比圆点早一帧。真人的手一直在动，所以圆点画出来以后总会再碰到它；只动一下就可能错过。
  await expect(async () => {
    await page.mouse.move(x + 1, y);
    await page.mouse.move(x, y);
    await expect(small("写文章页模板")).toBeVisible({ timeout: 700 });
  }).toPass({ timeout: 3000 });
  const held = await slider(page).inputValue();
  await page.waitForTimeout(300);
  expect(await slider(page).inputValue()).toBe(held);
  await expect(button(page, "暂停")).toBeVisible();
  await page.mouse.move(5, 300);
  await expect(small("写文章页模板")).toHaveCount(0);
  await expect.poll(async () => Number(await slider(page).inputValue())).toBeGreaterThan(Number(held));
  await page.mouse.move(x, y);
  await expect(small("写文章页模板")).toBeVisible();
  await page.mouse.click(x, y);
  await page.mouse.move(5, 300);
  await page.waitForTimeout(600);
  await expect(small("写文章页模板")).toBeVisible();
  await expect(button(page, "播放")).toBeVisible();
  await page.mouse.click(5, 300);
  await expect(small("写文章页模板")).toHaveCount(0);
});

test("过去-10 拖动画面时不弹出小卡片", async ({ page }) => {
  const { x, y } = await middle(node(page, "写文章页模板"));
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 40, y + 20, { steps: 4 });
  await page.waitForTimeout(600);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.mouse.up();
});

test("过去-12 过去-13 停在有软关联的卡片上，线变清楚，不弹说明；关联写在任务的小卡片里", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.mouse.move(5, 300);
  await seek(page, "2026-12-30T01:00:00.000Z");
  await page.waitForTimeout(100);
  const before = await picture(page);
  const { x, y } = await middle(node(page, "读《百年孤独》"));
  await page.mouse.move(x, y + 34);
  await expect.poll(() => picture(page)).not.toBe(before);
  await expect(page.getByRole("tooltip")).toHaveCount(0);
  await page.mouse.move(5, 300);
  await expect.poll(() => picture(page)).toBe(before);
  await node(page, "写文章页模板").press("Enter");
  const links = page.getByRole("dialog", { name: "写文章页模板" }).getByRole("region", { name: "关联" });
  await expect(links).toContainText("读《百年孤独》");
  await expect(links).toContainText("写书评");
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
  await expect(button(page, "播放")).toBeVisible();
  await expect(card).toBeVisible();
  await card.getByRole("button", { name: "去原卡片看" }).click();
  await expect(page).toHaveURL(/\/cards\/blog\?task=page$/);
  await button(page, "返回").click();
  await expect(player(page)).toContainText("2026-12-30");
  await node(page, "整体测试").press("Enter");
  await expect(page.getByRole("dialog", { name: "整体测试" })).toContainText("还没有开始");
});

test("过去-13 只有指着线才弹说明，最多一个，在鼠标旁边；路过不弹，移开就收起", async ({ page }) => {
  const label = page.getByRole("tooltip");
  // 有一头的卡片没有活跃任务，平时不显示这条线（过去-14）。
  await button(page, "全貌").click();
  const from = await middle(node(page, "写文章页模板"));
  const to = await middle(node(page, "读《百年孤独》"));
  // 线从一个任务弯到另一个任务，弯得不多。在两张卡片之间、没有任务的一竖条里从上往下找。
  const x = from.x + (to.x - from.x) * 0.75;
  const level = from.y + (to.y - from.y) * 0.75;
  const [top, bottom] = [level - 80, level + 60];
  await page.mouse.move(x, top);
  await page.mouse.move(x, bottom, { steps: 60 });
  await page.waitForTimeout(300);
  let found = 0;
  for (let y = Math.max(130, top); y < bottom && !found; y += 6) {
    await page.mouse.move(x, y);
    await page.waitForTimeout(220);
    expect(await label.count()).toBeLessThanOrEqual(1);
    if ((await label.count()) === 1 && (await label.innerText()).includes("写书评")) found = y;
  }
  expect(found).toBeGreaterThan(0);
  await expect(label).toContainText("搭建个人博客 · 写文章页模板");
  await expect(label).toContainText("读书计划 · 读《百年孤独》");
  const box = (await label.boundingBox())!;
  expect(Math.min(Math.abs(box.y + box.height - found), Math.abs(box.y - found))).toBeLessThan(30);
  await page.mouse.move(5, 300);
  await expect(label).toHaveCount(0);
});

test("件-15 点了任务马上按 Esc，小卡片收起后不会又弹出来", async ({ page }) => {
  const { x, y } = await middle(node(page, "写文章页模板"));
  await page.mouse.move(5, 300);
  await page.mouse.click(x, y);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(500);
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
