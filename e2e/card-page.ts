import { expect, type Page } from "@playwright/test";
import type { Program } from "./program.ts";

/** 详情页上常用的位置和动作。 */
export const open = async (page: Page, program: Program, address = "/cards/blog") => {
  await page.goto(program.url + address);
  await expect(page.getByRole("heading", { level: 1 }).or(page.getByRole("heading", { name: "这张卡片已经不在了" }))).toBeVisible();
};
export const lane = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
export const task = (page: Page, name: string) => page.getByRole("main").getByRole("button", { name, exact: true });
export const node = (page: Page, name: string) => page.locator('[data-kind="node"]').filter({ has: page.getByRole("button", { name, exact: true }) });
/** 任务流自己的节点。 */
export const root = (page: Page, name: string) => lane(page, name).locator('[data-kind="stream"]');
export const drawer = (page: Page) => page.getByRole("complementary");
export const part = (page: Page, name: string) => drawer(page).getByRole("region", { name, exact: true });
export const dialog = (page: Page, name: string) => page.getByRole("dialog", { name, exact: true });
export const item = (page: Page, name: string | RegExp) => page.getByRole("menuitem", { name, exact: typeof name === "string" });
export const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name });
export const toast = (page: Page) => page.getByRole("status");
export const doneButton = (page: Page) => button(page, /^显示已完成 \d/);
/** 连接弹窗里点“确定”。 */
export const confirm = (page: Page) => page.getByRole("dialog").getByRole("button", { name: "确定", exact: true }).click();
export const undo = async (page: Page) => {
  await toast(page).getByRole("button", { name: "撤销" }).click();
  await expect(toast(page)).toHaveText("已撤销");
};
export const plus = async (page: Page, name: string, choice: string) => {
  await node(page, name).hover();
  await node(page, name).getByRole("button", { name: "接着做什么" }).click();
  await item(page, choice).click();
};
