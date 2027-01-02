import { expect, type Page } from "@playwright/test";
import { test } from "./program.ts";

test.use({ seed: "focus" });

const names = (page: Page) => page.getByRole("region", { name: "正在进行" }).getByRole("article").getByRole("heading");
const card = (page: Page, name: string) => page.getByRole("article").filter({ has: page.getByRole("button", { name, exact: true }) });

/** 别的窗口标签盖住了这一页，或者又回来了。 */
const look = (page: Page, state: "hidden" | "visible") =>
  page.evaluate((value) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => value });
    document.dispatchEvent(new Event("visibilitychange"));
  }, state);

/** 两张都不是高优，只比最近动过。 */
async function plain(page: Page, url: string) {
  for (const id of ["page", "post"]) {
    const { ok } = await page.request.post(`${url}/api/commands/update-task`, { headers: { origin: url }, data: { id, from: { priority: "high" }, to: { priority: "normal" } } }).then((answer) => ({ ok: answer.ok() }));
    expect(ok).toBe(true);
  }
}

test("聚焦-19 停在这一页写备注，卡片不跳走；离开再回来、切走窗口再回来，才重新排", async ({ page, program }) => {
  await plain(page, program.url);
  await page.goto(program.url);
  await expect(names(page)).toHaveText(["春节去云南", "搭建个人博客"]);
  await card(page, "搭建个人博客").getByRole("button", { name: /^备注/ }).click();
  const notes = page.getByRole("dialog", { name: "备注", exact: true });
  await notes.getByRole("button", { name: "写备注" }).click();
  await page.getByRole("textbox", { name: "新备注" }).fill("刚写的");
  await page.keyboard.press("Control+Enter");
  await expect(card(page, "搭建个人博客").getByRole("button", { name: "备注 3 条" })).toBeVisible();
  await expect(names(page)).toHaveText(["春节去云南", "搭建个人博客"]);
  await look(page, "hidden");
  await look(page, "visible");
  await expect(names(page)).toHaveText(["搭建个人博客", "春节去云南"]);

  // 别处动了另一张，也不跳；离开这一页再回来才排。
  const note = { id: "n9", targetType: "task", targetId: "ticket", content: "别处写的" };
  expect((await page.request.post(`${program.url}/api/commands/add-note`, { headers: { origin: program.url }, data: note })).ok()).toBe(true);
  await expect(card(page, "春节去云南").getByRole("button", { name: "备注 1 条" })).toBeVisible();
  await expect(names(page)).toHaveText(["搭建个人博客", "春节去云南"]);
  await page.getByRole("button", { name: "全部", exact: true }).click();
  await page.getByRole("button", { name: "聚焦", exact: true }).click();
  await expect(names(page)).toHaveText(["春节去云南", "搭建个人博客"]);
});
