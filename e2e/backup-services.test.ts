import { mkdtempSync, readdirSync, renameSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, type Page } from "@playwright/test";
import { test as base } from "./program.ts";

const PASSWORD = "我的备份密码 2027";

/** 每个测试一个临时的“U 盘”。 */
const test = base.extend<{ disk: string }>({
  // 第一个参数必须写成解构，这是 Playwright 的规定。
  disk: async ({}, use) => {
    const folder = mkdtempSync(path.join(tmpdir(), "sagnex-disk-"));
    await use(folder);
    rmSync(folder, { recursive: true, force: true });
  },
});

const box = (page: Page) => page.getByRole("dialog", { name: "设置" });
const row = (page: Page, name: string) => box(page).getByRole("group", { name, exact: true });
const form = (page: Page) => page.getByRole("dialog", { name: /添加“文件夹”|修改/ });

async function openTab(page: Page) {
  await page.getByRole("button", { name: /^设置/ }).click();
  await box(page).getByRole("button", { name: "备份", exact: true }).click();
}
async function fill(page: Page, folder: string) {
  await box(page).getByRole("button", { name: "添加" }).click();
  await page.getByRole("menuitem", { name: /文件夹/ }).click();
  await form(page).getByLabel("文件夹位置").fill(folder);
}
async function add(page: Page, folder: string) {
  await fill(page, folder);
  await form(page).getByLabel("备份密码").fill(PASSWORD);
  await form(page).getByLabel("再填一遍").fill(PASSWORD);
  await form(page).getByRole("button", { name: "测试并启用" }).click();
  await expect(row(page, "文件夹")).toContainText("已备份");
}

test.beforeEach(async ({ page, program }) => {
  await page.goto(program.url);
  await openTab(page);
});

test("设置-5 填好、测试通过后启用，马上备份；没通过时说明原因，写的还在", async ({ page, disk }) => {
  await fill(page, path.join(disk, "没有这个"));
  const submit = form(page).getByRole("button", { name: "测试并启用" });
  await expect(submit).toBeDisabled();
  await form(page).getByLabel("备份密码").fill(PASSWORD);
  await form(page).getByLabel("再填一遍").fill("不一样");
  await expect(form(page).getByText("两遍还不一样")).toBeVisible();
  await expect(submit).toBeDisabled();
  await form(page).getByLabel("再填一遍").fill(PASSWORD);
  await submit.click();
  await expect(form(page).getByRole("alert")).toContainText("找不到这个文件夹");
  await expect(form(page).getByRole("alert")).toBeInViewport({ ratio: 1 });
  await expect(form(page).getByLabel("文件夹位置")).toHaveValue(path.join(disk, "没有这个"));
  await form(page).getByLabel("文件夹位置").fill(disk);
  await submit.click();
  await expect(row(page, "文件夹")).toContainText("已备份");
  expect(readdirSync(disk)).toEqual([expect.stringMatching(/^sagnex-[0-9a-f]{6}-.*\.enc$/)]);
  await expect(row(page, "备份密码")).toBeVisible();
});

test("设置-5 备份-16 立即备份、停用、移除，移除不删那边的备份", async ({ page, disk }) => {
  await add(page, disk);
  const before = readdirSync(disk);
  await row(page, "文件夹").getByRole("button", { name: "立即备份" }).click();
  await expect.poll(() => readdirSync(disk)).toEqual([expect.not.stringContaining(before[0]!)]);
  const choose = async (name: string) => {
    await row(page, "文件夹").getByRole("button", { name: "文件夹的操作" }).click();
    await page.getByRole("menuitem", { name, exact: true }).click();
  };
  await choose("停用");
  await expect(row(page, "文件夹")).toContainText("已停用");
  await expect(row(page, "文件夹").getByRole("button", { name: "立即备份" })).toBeDisabled();
  await choose("移除");
  await page.getByRole("dialog", { name: "移除“文件夹”" }).getByRole("button", { name: "移除" }).click();
  await expect(row(page, "文件夹")).toHaveCount(0);
  expect(readdirSync(disk)).toHaveLength(1);
});

test("设置-6 备份-30 备份-32 备份-33 从服务里选一份恢复，先看数量，服务的设置不变", async ({ page, program, disk }) => {
  await add(page, disk);
  const before = program.read().notes.length;
  const data = { id: "x", targetType: "card", targetId: "trip", content: "后来写的" };
  await page.request.post(`${program.url}/api/commands/add-note`, { data, headers: { origin: program.url } });
  await box(page).getByRole("button", { name: "选一份备份" }).click();
  const picker = page.getByRole("dialog", { name: "选一份备份" });
  await expect(picker.getByText("这台电脑存的")).toHaveCount(1);
  await picker.getByRole("button", { name: "从哪里恢复" }).click();
  await page.getByRole("menuitemradio", { name: "文件夹" }).click();
  await expect(picker.getByText("这台电脑存的，已加密")).toBeVisible();
  await picker.getByRole("button", { name: "选这份" }).click();
  const confirm = page.getByRole("dialog", { name: "从备份恢复" });
  await expect(confirm.getByRole("row", { name: `备注 ${before + 1} ${before}`, exact: true })).toBeVisible();
  await confirm.getByRole("button", { name: "恢复", exact: true }).click();
  await expect(picker).toHaveCount(0);
  expect(program.read().notes).toHaveLength(before);
  expect(program.backups().some((name) => name.endsWith("before-import.json"))).toBe(true);
  await expect(row(page, "文件夹")).toContainText("已备份");
});

test("备份-22 备份-31 换过密码后，旧的备份要填旧密码，填错了说明，不改数据", async ({ page, disk }) => {
  await add(page, disk);
  await row(page, "备份密码").getByRole("button", { name: "修改" }).click();
  const change = page.getByRole("dialog", { name: "修改备份密码" });
  for (const label of ["备份密码", "再填一遍"]) await change.getByLabel(label).fill("一个全新的备份密码");
  await change.getByRole("button", { name: "修改" }).click();
  await expect(change).toHaveCount(0);
  await box(page).getByRole("button", { name: "选一份备份" }).click();
  await page.locator('input[type="file"]').setInputFiles(path.join(disk, readdirSync(disk)[0]!));
  const unlock = page.getByRole("dialog", { name: "打开加密的备份" });
  await unlock.getByLabel("备份密码").fill("不对的密码");
  await unlock.getByRole("button", { name: "打开" }).click();
  await expect(unlock.getByRole("alert")).toContainText("密码不对");
  await unlock.getByLabel("备份密码").fill(PASSWORD);
  await unlock.getByRole("button", { name: "打开" }).click();
  await expect(page.getByRole("dialog", { name: "从备份恢复" })).toBeVisible();
  await expect(unlock).toHaveCount(0);
});

test("设置-7 备份-28 需要看一下时，设置按钮有小红点，点开直接到备份；agent 看不到服务", async ({ page, program, disk }) => {
  await add(page, disk);
  await expect(page.getByRole("button", { name: "设置", exact: true })).toHaveCount(1);
  renameSync(disk, `${disk}-away`);
  await row(page, "文件夹").getByRole("button", { name: "立即备份" }).click();
  await expect(row(page, "文件夹")).toContainText(/找不到这个文件夹.*再试/);
  renameSync(`${disk}-away`, disk);
  await page.route("**/api/backup/services", async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...((await response.json()) as object), attention: true } });
  });
  await page.reload();
  const settings = page.getByRole("button", { name: "设置，备份需要看一下" });
  await expect(settings).toHaveAttribute("data-marked", "true");
  await settings.click();
  await expect(row(page, "文件夹")).toBeVisible();
  const call = await page.request.post(`${program.url}/api/agent/x/list_backups`, { data: {}, headers: { origin: program.url } });
  expect(call.status()).toBe(404);
});
