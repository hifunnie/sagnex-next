import { expect, type Locator, type Page } from "@playwright/test";
import { drawer, node, open, part, root, task } from "./card-page.ts";
import type { Program } from "./program.ts";
import { test } from "./program.ts";

test.use({ seed: "detail", viewport: { width: 1280, height: 420 } });

/** 光圈有没有散开，从开始到现在。 */
const spreading = (target: Locator) => target.evaluate((el) => getComputedStyle(el, "::after").animationName !== "none");
/** 顶栏下面这一块的正中，差多少算在中间 */
const NEAR = 30;
/** 在不在画面中间。页面已经滚到头时不可能再近，也算。 */
const centered = (target: Locator) =>
  target.evaluate((el, near) => {
    const { top, height } = el.getBoundingClientRect();
    const page = document.documentElement;
    const bar = document.querySelector("header")!.getBoundingClientRect().bottom;
    const atEnd = Math.abs(page.scrollTop + window.innerHeight - page.scrollHeight) < 2 || page.scrollTop === 0;
    const off = Math.round(top + height / 2 - (bar + window.innerHeight) / 2);
    return atEnd || Math.abs(off) <= near ? "中间" : `差 ${off}，滚到 ${page.scrollTop}`;
  }, NEAR);
/** 等画面停稳，再看滚到了哪里。 */
async function settled(page: Page) {
  let last = -1;
  await expect.poll(async () => {
    const now = await page.evaluate(() => window.scrollY);
    const same = now === last;
    last = now;
    return same;
  }, { intervals: [150] }).toBe(true);
  return last;
}
const ring = (target: Locator) => target.evaluate((el) => getComputedStyle(el).boxShadow);

async function arrived(target: Locator) {
  await settled(target.page());
  expect(await centered(target)).toBe("中间");
  await expect(target).toBeInViewport({ ratio: 1 });
  expect(await spreading(target)).toBe(true);
}

/** 从《读书计划》里的关联跳到“写文章页模板”。 */
async function follow(page: Page, program: Program) {
  await open(page, program, "/cards/read?task=book");
  await part(page, "关联").getByRole("button", { name: /写文章页模板/ }).click();
  await expect(drawer(page).getByRole("textbox", { name: "名称" })).toHaveValue("写文章页模板");
}

test("抽屉-13 点关联跳过去：停在中间，光圈散开一次；在图上直接点的、后退回来的不散开", async ({ page, program }) => {
  await follow(page, program);
  await arrived(node(page, "写文章页模板"));
  await part(page, "后一步").getByRole("button", { name: /接上评论功能/ }).click();
  await arrived(node(page, "接上评论功能"));
  const before = await settled(page);
  await task(page, "接上评论功能").click();
  expect(await spreading(node(page, "接上评论功能"))).toBe(false);
  await node(page, "接上评论功能").getByRole("button", { name: "接上评论功能" }).press("Enter");
  expect(await settled(page)).toBe(before);
  await page.goBack();
  await expect(drawer(page).getByRole("textbox", { name: "名称" })).toHaveValue("读《百年孤独》");
  expect(await spreading(node(page, "读《百年孤独》"))).toBe(false);
});

test("抽屉-13 光圈先停住约半秒，再散开变淡；只有一次，前后不到两秒", async ({ page, program }) => {
  await follow(page, program);
  const at = (ms: number) =>
    node(page, "写文章页模板").evaluate((el, time) => {
      const halo = el.getAnimations({ subtree: true }).find((one) => (one as CSSAnimation).animationName.includes("spread"))!;
      halo.pause();
      halo.currentTime = time;
      const { boxShadow, opacity } = getComputedStyle(el, "::after");
      const { endTime, iterations } = halo.effect!.getComputedTiming();
      return { size: parseFloat(boxShadow.split(" ").at(-1)!), opacity: Number(opacity), end: Number(endTime), iterations };
    }, ms);
  const [waiting, shown, held, later, over] = [await at(100), await at(450), await at(780), await at(1300), await at(1690)];
  expect(waiting.opacity).toBe(0);
  expect([held.size, held.opacity]).toEqual([shown.size, shown.opacity]);
  expect(shown.opacity).toBeGreaterThan(0.4);
  expect(later.size).toBeGreaterThan(held.size);
  expect(later.opacity).toBeLessThan(held.opacity);
  expect(over.opacity).toBeLessThan(0.02);
  expect([shown.iterations, shown.end < 2000]).toEqual([1, true]);
});

test("抽屉-13 从抽屉跳到任务流时，它的节点也散开；直接点节点不散开", async ({ page, program }) => {
  await open(page, program, "/cards/blog?task=post");
  await part(page, "所在的任务流").getByRole("button", { name: /未命名任务流/ }).click();
  const head = page.locator('[data-kind="stream"][data-selected]');
  await expect(head).toBeInViewport({ ratio: 1 });
  expect(await spreading(head)).toBe(true);
  await root(page, "开发上线").getByRole("button", { name: "开发上线" }).click();
  await expect(root(page, "开发上线")).toHaveAttribute("data-selected");
  expect(await spreading(root(page, "开发上线"))).toBe(false);
});

test("抽屉-14 选中的任务外面有一圈深色边，鼠标停在上面也在；关上抽屉就没有", async ({ page, program }) => {
  await open(page, program, "/cards/blog?task=page");
  const picked = node(page, "写文章页模板");
  const mark = "rgb(15, 118, 82) 0px 0px 0px 4px";
  await expect.poll(() => ring(picked)).toContain(mark);
  await picked.hover();
  await expect.poll(() => ring(picked)).toContain(mark);
  await page.keyboard.press("Escape");
  await expect(drawer(page)).toHaveCount(0);
  await expect.poll(() => ring(picked)).not.toContain(mark);
});
