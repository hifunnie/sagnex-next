import { expect, type Locator, type Page } from "@playwright/test";
import { test } from "./program.ts";

test.use({ seed: "detail" });

const MOST = 80;

/** 一直按 Tab，直到光标到了这里。到不了就是键盘用不了。 */
async function tabTo(page: Page, target: Locator) {
  for (let step = 0; step < MOST; step += 1) {
    if (await target.evaluate((el) => el === document.activeElement).catch(() => false)) return;
    await page.keyboard.press("Tab");
  }
  throw new Error(`按 Tab 到不了：${target.toString()}`);
}

async function press(page: Page, target: Locator, key = "Enter") {
  await tabTo(page, target);
  await page.keyboard.press(key);
}

const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: true }).first();

test("通-5 只用键盘新建卡片和任务、改状态，再返回", async ({ page, program }) => {
  await page.goto(program.url);
  await expect(page.getByRole("heading", { name: "正在进行" })).toBeVisible();
  await press(page, button(page, "新建"));
  await page.keyboard.type("学游泳");
  await press(page, button(page, "新建并打开"));
  await expect(page.getByRole("heading", { name: "学游泳" })).toBeVisible();
  await press(page, button(page, /新建任务流|新建第一条任务流/));
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.type("准备");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("textbox", { name: /^任务/ })).toBeFocused();
  await page.keyboard.type("买泳镜");
  await press(page, button(page, "新建"));
  await expect.poll(() => program.read().tasks.some((task) => task.title === "买泳镜")).toBe(true);

  const drawer = page.getByRole("complementary");
  await expect(drawer).toBeVisible();
  await page.keyboard.press("Escape");
  await press(page, page.getByRole("button", { name: /^买泳镜/ }));
  await expect(drawer).toBeVisible();
  await press(page, drawer.getByRole("button", { name: "进行中" }));
  await press(page, drawer.getByRole("button", { name: "确定" }));
  await expect.poll(() => program.read().tasks.find((task) => task.title === "买泳镜")?.status).toBe("in_progress");
  await expect(drawer.getByRole("button", { name: "确定" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(drawer).toHaveCount(0);
  await press(page, button(page, "返回"));
  await expect(page.getByRole("heading", { name: "正在进行" })).toBeVisible();
});

test("通-5 只用键盘切换页面、筛选、改设置", async ({ page, program }) => {
  await page.goto(program.url);
  await expect(page.getByRole("heading", { name: "正在进行" })).toBeVisible();
  const days = button(page, /天内到期的，点一下修改$/);
  await press(page, days);
  await press(page, button(page, "30 天"), "Space");
  await expect(days).toHaveText("30");
  await press(page, button(page, "全部"));
  await press(page, button(page, "筛选"));
  await page.keyboard.type("学习");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Escape");
  await expect(page.getByText("共 1 张卡片")).toBeVisible();
  await press(page, button(page, "设置"));
  const box = page.getByRole("dialog", { name: "设置" });
  await press(page, box.getByRole("button", { name: "始终减少" }), "Space");
  await expect(box.getByRole("button", { name: "始终减少" })).toHaveAttribute("aria-pressed", "true");
  await press(page, box.getByRole("switch", { name: "弹窗背景模糊" }), "Space");
  await expect(box.getByRole("switch", { name: "弹窗背景模糊" })).toHaveAttribute("aria-checked", "true");
  await press(page, box.getByRole("button", { name: "标签", exact: true }));
  await press(page, box.getByRole("button", { name: "标签操作" }).first());
  await expect(page.getByRole("menuitem", { name: /删除标签/ })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await expect(box).toHaveCount(0);
  await expect(button(page, "设置")).toBeFocused();
});

test("通-5 只用键盘看“过去”：播放、拖时间、打开任务的小卡片", async ({ page, program }) => {
  await page.goto(`${program.url}/past`);
  const task = page.getByRole("button", { name: /^写文章页模板/ });
  await expect(task).toBeAttached();
  await press(page, task);
  await expect(page.getByRole("dialog", { name: "写文章页模板" })).toBeVisible();
  await page.keyboard.press("Escape");
  const slider = page.getByRole("slider", { name: "时间" });
  await tabTo(page, slider);
  const before = await slider.getAttribute("aria-valuetext");
  await page.keyboard.press("ArrowLeft");
  await expect(slider).not.toHaveAttribute("aria-valuetext", before!);
});

test("通-5 每一处能按 Tab 到的地方，都看得出现在在哪里", async ({ page, program }) => {
  const read = () =>
    page.evaluate(() => {
      const el = document.activeElement as HTMLElement;
      const { outlineStyle, outlineWidth, outlineColor, boxShadow, borderColor } = getComputedStyle(el);
      const own = outlineStyle !== "none" && parseFloat(outlineWidth) >= 2 ? outlineColor : "";
      // 输入框用绿色的边，搜索框的边在它外面一层。
      const around = [boxShadow, borderColor, getComputedStyle(el.parentElement ?? el).borderColor].join(" ");
      return { name: `${el.tagName} ${el.getAttribute("aria-label") ?? el.textContent?.slice(0, 20) ?? ""}`, own, around };
    });
  const accent = "rgb(15, 118, 82)";
  // 颜色立即到位，不用等过渡。
  await page.emulateMedia({ reducedMotion: "reduce" });
  const bad: string[] = [];
  for (const path of ["/", "/all", "/past", "/cards/blog?task=page"]) {
    await page.goto(`${program.url}${path}`);
    await expect(page.getByRole("main")).toBeVisible();
    await page.waitForTimeout(200);
    for (let step = 0; step < 45; step += 1) {
      await page.keyboard.press("Tab");
      const { name, own, around } = await read();
      if (name.startsWith("BODY")) break;
      if (!own && !around.includes(accent)) bad.push(`${path} ${name}`);
    }
  }
  expect([...new Set(bad)]).toEqual([]);
});
