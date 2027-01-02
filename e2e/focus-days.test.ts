import { expect, type Page } from "@playwright/test";
import { test } from "./program.ts";

test.beforeEach(async ({ page, program }) => {
  await page.goto(program.url);
  await expect(result(page)).toBeVisible();
});

const daysButton = (page: Page) => page.getByRole("button", { name: /天内到期的，点一下修改$/ });
const result = (page: Page) => page.getByRole("button", { name: /^快到期 \d|^近期没有截止/ });
const choices = (page: Page) => page.getByRole("dialog", { name: "看几天内到期的" });
const own = (page: Page) => choices(page).getByRole("textbox", { name: "自定义天数" });
const daysOf = async (page: Page, url: string) => ((await (await page.request.get(`${url}/api/workspace`)).json()) as { settings: { dueDays: number } }).settings.dueDays;

test("聚焦-13 聚焦-17 左边选天数，右边的数量马上变；刷新后还在，可以撤销", async ({ page, program }) => {
  await expect(result(page)).toHaveText("快到期 4逾期 1");
  await daysButton(page).click();
  const fourteen = choices(page).getByRole("button", { name: "14 天", exact: true });
  await expect(fourteen).toHaveAttribute("aria-pressed", "true");
  await expect(fourteen).toBeFocused();
  await choices(page).getByRole("button", { name: "3 天", exact: true }).click();
  await expect(choices(page)).toHaveCount(0);
  await expect(daysButton(page)).toHaveText("3");
  await expect(daysButton(page)).toBeFocused();
  await expect(result(page)).not.toHaveText("快到期 4逾期 1");
  expect(await daysOf(page, program.url)).toBe(3);
  await page.reload();
  await expect(daysButton(page)).toHaveText("3");
  await page.keyboard.press("Control+z");
  await expect(daysButton(page)).toHaveText("14");
  await expect(result(page)).toHaveText("快到期 4逾期 1");
});

test("聚焦-17 可以自己填，填得不对就说明，不保存也不改掉填的字", async ({ page, program }) => {
  const narrow = (await daysButton(page).boundingBox())?.width ?? 0;
  await daysButton(page).click();
  for (const wrong of ["0", "1000", "三天", ""]) {
    await own(page).fill(wrong);
    await own(page).press("Enter");
    await expect(choices(page).getByRole("alert")).toHaveText("请填 1 到 999 的整数");
    await expect(own(page)).toHaveValue(wrong);
  }
  expect(await daysOf(page, program.url)).toBe(14);
  await own(page).fill("365");
  await expect(choices(page).getByRole("alert")).toHaveCount(0);
  await choices(page).getByRole("button", { name: "确定" }).click();
  await expect(daysButton(page)).toHaveText("365");
  expect((await daysButton(page).boundingBox())?.width).toBeGreaterThan(narrow);
  await daysButton(page).click();
  await expect(own(page)).toHaveValue("365");
  await own(page).fill("45");
  await own(page).press("Enter");
  await expect(daysButton(page)).toHaveText("45");
  expect((await daysButton(page).boundingBox())?.width).toBe(narrow);
});

test("聚焦-13 两边同时只开一个，打开左边不改底色", async ({ page }) => {
  const color = () => daysButton(page).evaluate((el) => getComputedStyle(el).backgroundColor);
  const before = await color();
  await result(page).click();
  await expect(page.getByRole("dialog", { name: "快到期的任务" })).toBeVisible();
  await daysButton(page).click();
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await expect(choices(page)).toBeVisible();
  expect(await color()).toBe(before);
});

test("聚焦-18 左边的颜色和说明跟着最急的一项变", async ({ page, program }) => {
  const seen = new Set<string>();
  const expectUrgent = async (urgent: string, says: RegExp) => {
    await page.reload();
    await expect(daysButton(page)).toHaveAttribute("data-urgent", urgent);
    await expect(daysButton(page)).toHaveAccessibleName(says);
    seen.add(await daysButton(page).evaluate((el) => getComputedStyle(el).backgroundColor));
  };
  /** 做完最急的一项，就轮到下一项。 */
  const finishFirst = async () => {
    await result(page).click();
    await page.getByRole("dialog", { name: "快到期的任务" }).getByRole("menuitem").first().click();
    const id = new URL(page.url()).searchParams.get("task");
    const from = program.read().tasks.find((task) => task.id === id)?.status;
    const done = await page.request.post(`${program.url}/api/commands/set-task-status`, { headers: { origin: program.url, "x-request-id": crypto.randomUUID() }, data: { id, from, to: "done" } });
    expect(done.ok(), await done.text()).toBe(true);
    await page.goto(program.url);
  };
  await expectUrgent("overdue", /^有逾期的。看 14 天/);
  await finishFirst();
  await expectUrgent("soon", /^三天内有要到期的。看 14 天/);
  await finishFirst();
  await expectUrgent("later", /^看 14 天/);
  await finishFirst();
  await finishFirst();
  await expectUrgent("none", /^看 14 天/);
  await expect(result(page)).toHaveText("近期没有截止");
  expect(seen.size).toBe(4);
});

test("聚焦-18 通-3 窄屏上天数是三位数时，标题不折行，也不能左右滚动", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 850 });
  const title = page.getByRole("heading", { name: "正在进行" });
  const before = (await title.boundingBox())?.height;
  await daysButton(page).click();
  await own(page).fill("365");
  await own(page).press("Enter");
  await expect(daysButton(page)).toHaveText("365");
  const [head, pair] = [await title.boundingBox(), await result(page).boundingBox()];
  expect(head?.height).toBe(before);
  expect(head?.height).toBeLessThan(34);
  expect(pair?.y).toBeLessThan(head?.y ?? 0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("件-10 聚焦-18 鼠标在天数里面移动，提示一直在，不闪；点过以后不再弹出，移开再来才有", async ({ page }) => {
  const box = await daysButton(page).boundingBox();
  if (!box) throw new Error("没有天数");
  const tip = page.locator('[popover][aria-hidden="true"]');
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + 3, y);
  await expect(tip).toBeVisible();
  await expect(tip).toContainText("看 14 天内到期的");
  await tip.evaluate((el) => el.addEventListener("toggle", () => (el.dataset["changes"] = String(Number(el.dataset["changes"] ?? 0) + 1))));
  for (let x = 3; x < box.width - 2; x += 1) await page.mouse.move(box.x + x, y);
  for (let dy = 2; dy < box.height - 2; dy += 1) await page.mouse.move(box.x + box.width / 2, box.y + dy);
  await page.waitForTimeout(300);
  await expect(tip).toBeVisible();
  expect(await tip.getAttribute("data-changes")).toBeNull();

  await page.mouse.click(box.x + box.width / 2, y);
  await page.keyboard.press("Escape");
  await page.mouse.move(box.x + 3, y, { steps: 5 });
  await page.waitForTimeout(300);
  await expect(tip).toBeHidden();
  await page.mouse.move(5, 300);
  await page.mouse.move(box.x + 3, y);
  await expect(tip).toBeVisible();
});
