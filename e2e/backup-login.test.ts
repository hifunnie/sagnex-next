import { expect, type Page } from "@playwright/test";
import { test } from "./program.ts";

const LOGIN = "**/api/backup/services/login";
const form = (page: Page) => page.getByRole("dialog", { name: "添加“Google Drive”" });
const login = (page: Page) => form(page).getByRole("group", { name: "登录", exact: true });

/** 不连 Google：登录的回答由测试给。 */
async function open(page: Page, url: string) {
  const google = { state: { state: "waiting" } as object };
  await page.route(LOGIN, (route) => route.fulfill({ json: { id: "login-1", url: "https://www.google.com/device", code: "ABC-DEF-GHI" } }));
  await page.route(`${LOGIN}/login-1`, (route) => route.fulfill({ json: google.state }));
  await page.goto(url);
  await page.getByRole("button", { name: /^设置/ }).click();
  const box = page.getByRole("dialog", { name: "设置" });
  await box.getByRole("button", { name: "备份", exact: true }).click();
  await box.getByRole("button", { name: "添加" }).click();
  await page.getByRole("menuitem", { name: /Google Drive/ }).click();
  return google;
}

test("设置-11 填好客户端才能登录，显示网址和代码，同意后写已登录，交出去的只是登录的编号", async ({ page, program }) => {
  const google = await open(page, program.url);
  await expect(login(page).getByRole("button")).toBeDisabled();
  await form(page).getByLabel("客户端 ID").fill("客户端-1");
  await form(page).getByLabel("客户端密钥").fill("口令-1");
  await login(page).getByRole("button", { name: "登录" }).click();
  await expect(form(page).getByRole("link")).toHaveAttribute("href", "https://www.google.com/device");
  await expect(form(page).getByText("ABC-DEF-GHI")).toBeVisible();
  await expect(login(page)).toContainText("正在等你同意");
  await form(page).getByRole("group", { name: "加密", exact: true }).getByRole("switch").click();
  const submit = form(page).getByRole("button", { name: "测试并启用" });
  await expect(submit).toBeDisabled();
  google.state = { state: "done" };
  await expect(login(page)).toContainText("已登录");
  await expect(form(page).getByText("ABC-DEF-GHI")).toHaveCount(0);
  const sent = page.waitForRequest("**/api/backup/services/add");
  await submit.click();
  expect((await sent).postDataJSON()).toMatchObject({ kind: "gdrive", values: { login: "login-1", folder: "Sagnex" } });
  await expect(form(page).getByRole("alert")).toContainText("作废");
});

test("设置-11 没有同意时写明原因，可以重新登录；关掉弹窗就作废", async ({ page, program }) => {
  const google = await open(page, program.url);
  await form(page).getByLabel("客户端 ID").fill("客户端-1");
  await form(page).getByLabel("客户端密钥").fill("口令-1");
  google.state = { state: "failed", text: "没有得到同意。" };
  await login(page).getByRole("button", { name: "登录" }).click();
  await expect(form(page).getByRole("alert")).toContainText("没有得到同意");
  google.state = { state: "waiting" };
  await login(page).getByRole("button", { name: "登录" }).click();
  await expect(form(page).getByRole("alert")).toHaveCount(0);
  const cancelled = page.waitForRequest(`${LOGIN}/cancel`);
  await form(page).getByRole("button", { name: "取消" }).click();
  await cancelled;
});
