import { expect, type Page } from "@playwright/test";
import { open } from "./card-page.ts";
import { test } from "./program.ts";

test.use({ seed: "detail" });

const STATUSES = ["done", "in_progress", "paused", "todo"];

interface Look {
  status: string;
  /** 大的有竖条，小方块没有 */
  bar: string;
  block: string;
  shadow: string;
  title: string;
}

/** 页面上用卡片表示的每个任务长什么样。 */
const looks = (page: Page): Promise<Look[]> =>
  page.locator('[data-kind="node"], [data-kind="focal"], button[data-status][aria-label*=" · "]').evaluateAll((all) =>
    all.map((el) => {
      const [box, bar] = [getComputedStyle(el), getComputedStyle(el, "::before")];
      return {
        status: el.getAttribute("data-status")!,
        bar: el.hasAttribute("data-kind") ? `${bar.backgroundColor} ${bar.borderTopWidth}` : "",
        block: `${box.backgroundColor} ${box.borderTopColor} ${box.borderTopStyle}`,
        shadow: box.boxShadow,
        title: getComputedStyle(el.querySelector("button") ?? el).color,
      };
    }),
  );
const different = (all: Look[], part: "bar" | "block") =>
  STATUSES.map((status) => [...new Set(all.filter((look) => look.status === status && look[part]).map((look) => look[part]))]);

test("样-9 每个页面上，同一种状态的任务样子都一样；四种状态分得开，已完成的没有阴影、名称更浅", async ({ page, program }) => {
  await page.goto(program.url);
  await expect(page.getByRole("heading", { name: "正在进行" })).toBeVisible();
  const focus = await looks(page);
  expect([...new Set(focus.map((look) => look.status))].toSorted()).toEqual(STATUSES);
  await open(page, program);
  await page.getByRole("button", { name: /^显示已完成/ }).first().click();
  const detail = await looks(page);
  const all = [...focus, ...detail];
  for (const part of ["block", "bar"] as const) {
    const each = different(all, part);
    expect(each.map((list) => list.length), part).toEqual([1, 1, 1, 1]);
    expect(new Set(each.flat()).size, part).toBe(4);
  }
  const of = (status: string) => detail.find((look) => look.status === status)!;
  expect(of("done").shadow).toBe("none");
  expect(of("done").title).not.toBe(of("todo").title);
});

test("样-9 聚焦-7 聚焦的任务里，状态和日期没有另外的底色；连线都是实线", async ({ page, program }) => {
  await page.goto(program.url);
  const focal = page.locator('[data-kind="focal"]');
  await expect(focal.first()).toBeVisible();
  const colors = await focal.locator("span").evaluateAll((all) => all.map((el) => getComputedStyle(el).backgroundColor));
  expect(new Set(colors)).toEqual(new Set(["rgba(0, 0, 0, 0)"]));
  const dashes = await page.locator("article svg g[data-status] path").evaluateAll((all) => all.map((el) => getComputedStyle(el).strokeDasharray));
  expect(new Set(dashes)).toEqual(new Set(["none"]));
});
