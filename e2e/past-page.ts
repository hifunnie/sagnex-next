import type { Locator, Page } from "@playwright/test";

export const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: true });
/** 图上的任务。名称后面跟着当时的状态 */
export const node = (page: Page, title: string) => page.getByRole("group", { name: "当时的任务" }).getByRole("button", { name: new RegExp(`^${title}，`) });
export const slider = (page: Page) => page.getByRole("slider", { name: "时间" });
export const player = (page: Page) => page.getByRole("group", { name: "播放" });
export const tally = (page: Page) => page.getByRole("list", { name: "当时的数量" }).getByRole("listitem");
/** 看得见的字幕，从上到下。最上面那行正在淡出，不算 */
export const lines = (page: Page) => page.locator('[data-row="2"], [data-row="1"], [data-row="0"]');
export const history = (page: Page) => page.getByRole("dialog", { name: "发生过的事" });
export const picture = (page: Page) => page.locator("canvas").evaluate((el: HTMLCanvasElement) => el.toDataURL());
export const middle = async (target: Locator) => {
  const { x, y, width, height } = (await target.boundingBox())!;
  return { x: x + width / 2, y: y + height / 2 };
};
export const seek = (page: Page, time: string) => slider(page).fill(String(Date.parse(time)));
