import { mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, type Page } from "@playwright/test";
import { DEFAULT_SETTINGS } from "@sagnex/domain";
import { makeBackup } from "../packages/server/src/backup/backup-file.ts";
import { test as base } from "./program.ts";
import { emptyWorkspace, NOW } from "./workspace.ts";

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
const form = (page: Page) => page.getByRole("dialog", { name: /添加“文件夹”|修改“/ });

const manager = (page: Page) => page.getByRole("dialog", { name: "文件夹", exact: true });
const inManager = (page: Page, name: string) => manager(page).getByRole("group", { name, exact: true });
/** 每一份备份那一行都有“恢复”按钮 */
const files = (page: Page) => manager(page).getByRole("button", { name: "恢复", exact: true });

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
/** 打开“管理”，换到某一页。 */
async function manage(page: Page, name = "备份文件") {
  await row(page, "文件夹").getByRole("button", { name: "管理" }).click();
  await manager(page).getByRole("button", { name, exact: true }).click();
}
async function choose(page: Page, rule: string, value: string) {
  await inManager(page, rule).getByRole("button", { name: new RegExp(`^${rule}`) }).click();
  await page.getByRole("menuitemradio", { name: value, exact: true }).click();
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
  await expect(form(page).getByRole("alert")).toBeInViewport({ ratio: 0.98 });
  await expect(form(page).getByLabel("文件夹位置")).toHaveValue(path.join(disk, "没有这个"));
  await form(page).getByLabel("文件夹位置").fill(disk);
  await submit.click();
  await expect(row(page, "文件夹")).toContainText("已备份");
  expect(readdirSync(disk)).toEqual([expect.stringMatching(/^sagnex-[0-9a-f]{6}-.*\.enc$/)]);
  await expect(row(page, "备份密码")).toBeVisible();
});

test("设置-5 设置-8 备份-16 一行看清情况，点管理做全部操作；移除不删那边的备份", async ({ page, disk }) => {
  await add(page, disk);
  await expect(row(page, "文件夹")).toContainText(disk);
  await expect(row(page, "文件夹")).toContainText(/已备份 · 1 份，共 \d+ (B|KB) · 每天/);
  await expect(row(page, "文件夹").getByRole("button")).toHaveCount(1);
  await manage(page);
  await expect(manager(page)).toContainText(/已备份 · 下次 /);
  await expect(files(page)).toHaveCount(1);
  await manager(page).getByRole("button", { name: "立即备份" }).click();
  await expect(files(page)).toHaveCount(2);
  expect(readdirSync(disk)).toHaveLength(2);
  const box = await manager(page).boundingBox();
  await manager(page).getByRole("button", { name: "连接", exact: true }).click();
  expect(await manager(page).boundingBox()).toEqual(box);
  await expect(inManager(page, "文件夹位置")).toContainText(disk);
  await inManager(page, "测试连接").getByRole("button").click();
  await expect(page.getByText("“文件夹”可以正常存取")).toBeVisible();
  await inManager(page, "名称和连接").getByRole("button", { name: "修改" }).click();
  await expect(form(page).getByLabel("名称")).toHaveValue("文件夹");
  await form(page).getByRole("button", { name: "取消" }).click();
  await inManager(page, "启用").getByRole("switch").click();
  await expect(manager(page)).toContainText("已停用");
  await expect(manager(page).getByRole("button", { name: "立即备份" })).toBeDisabled();
  await inManager(page, "移除").getByRole("button").click();
  await page.getByRole("dialog", { name: "移除“文件夹”" }).getByRole("button", { name: "移除" }).click();
  await expect(manager(page)).toHaveCount(0);
  await expect(row(page, "文件夹")).toHaveCount(0);
  expect(readdirSync(disk)).toHaveLength(2);
});

test("设置-9 添加时能改 3 项规则，和管理里的一致；关掉加密就不用设密码", async ({ page, disk }) => {
  await fill(page, disk);
  const rule = (name: string) => form(page).getByRole("group", { name, exact: true });
  await rule("多久备份一次").getByRole("button").click();
  await page.getByRole("menuitemradio", { name: "每周", exact: true }).click();
  await rule("留多久").getByRole("button").click();
  await page.getByRole("menuitemradio", { name: "1 年", exact: true }).click();
  await rule("加密").getByRole("switch").click();
  await expect(rule("加密")).toContainText("都能看到你的计划");
  await expect(form(page).getByLabel("备份密码")).toHaveCount(0);
  await form(page).getByRole("button", { name: "测试并启用" }).click();
  await expect(row(page, "文件夹")).toContainText("每周 · 没有加密");
  // 第一份在后台写，比页面上的字晚一点。
  await expect.poll(() => readdirSync(disk)).toEqual([expect.stringMatching(/\.json$/)]);
  await manage(page, "备份规则");
  await expect(inManager(page, "多久备份一次").getByRole("button")).toHaveText("每周");
  await expect(inManager(page, "留多久").getByRole("button")).toHaveText("1 年");
  await inManager(page, "加密").getByRole("switch").click();
  const lock = page.getByRole("dialog", { name: "设备份密码" });
  for (const label of ["备份密码", "再填一遍"]) await lock.getByLabel(label).fill(PASSWORD);
  await lock.getByRole("button", { name: "打开加密" }).click();
  await expect(inManager(page, "加密").getByRole("switch")).toBeChecked();
  await inManager(page, "加密").getByRole("switch").click();
  await expect(page.getByRole("dialog", { name: "不再加密" })).toContainText("都能看到你的计划");
});

test("备份-34 备份-37 改规则立即生效；会多删备份时先写明删几份，取消就不改", async ({ page, disk }) => {
  await add(page, disk);
  const [own = ""] = readdirSync(disk);
  const device = own.slice(0, "sagnex-ffffff".length);
  for (let n = 0; n < 6; n += 1) {
    const at = new Date(Date.now() - (n + 10) * 24 * 3_600_000).toISOString().replaceAll(":", "-");
    writeFileSync(path.join(disk, `${device}-${at}.enc`), "旧的");
  }
  await manage(page, "备份规则");
  await choose(page, "多久备份一次", "每 6 小时");
  await expect(inManager(page, "多久备份一次").getByRole("button")).toHaveText("每 6 小时");
  await choose(page, "留多久", "7 天");
  const confirm = page.getByRole("dialog", { name: "改备份规则" });
  await expect(confirm).toContainText("多删 2 份");
  await confirm.getByRole("button", { name: "取消" }).click();
  await expect(inManager(page, "留多久").getByRole("button")).toHaveText("30 天");
  await choose(page, "留多久", "7 天");
  await confirm.getByRole("button", { name: "改", exact: true }).click();
  await expect(inManager(page, "留多久").getByRole("button")).toHaveText("7 天");
  expect(readdirSync(disk)).toHaveLength(7);
  await manager(page).getByRole("button", { name: "立即备份" }).click();
  await expect.poll(() => readdirSync(disk).length).toBe(5);
});

test("备份-38 备份-39 备份-40 备份-41 看备份文件：下载、一直保留、删除、多选删除，连不上时说明原因", async ({ page, disk }) => {
  await add(page, disk);
  writeFileSync(path.join(disk, "sagnex-ffffff-2026-01-01T00-00-00.000Z.enc"), "别的电脑");
  await manage(page);
  await expect(files(page)).toHaveCount(2);
  await expect(manager(page).getByText("12 B · 已加密 · 另一台电脑存的")).toBeVisible();
  await expect(manager(page).getByRole("button", { name: "一直保留" })).toHaveCount(1);
  const download = page.waitForEvent("download");
  await manager(page).getByRole("button", { name: "下载" }).last().click();
  const got = await download;
  expect(got.suggestedFilename()).toBe("sagnex-ffffff-2026-01-01T00-00-00.000Z.enc");
  expect(readFileSync(await got.path(), "utf8")).toBe("别的电脑");
  await manager(page).getByRole("button", { name: "一直保留" }).click();
  await expect(manager(page).getByRole("button", { name: "取消一直保留" })).toBeVisible();

  await manager(page).getByRole("button", { name: "多选" }).click();
  await manager(page).getByRole("button", { name: "全选" }).click();
  await manager(page).getByRole("checkbox").first().click();
  await expect(manager(page).getByText("选了 1 份")).toBeVisible();
  await manager(page).getByRole("button", { name: "删除" }).click();
  const confirm = page.getByRole("dialog", { name: "删除 1 份备份" });
  await expect(confirm).toContainText("另一台电脑存的");
  await confirm.getByRole("button", { name: "取消" }).click();
  await expect(manager(page).getByText("选了 1 份")).toBeVisible();
  await manager(page).getByRole("button", { name: "删除" }).click();
  await confirm.getByRole("button", { name: "删除" }).click();
  await expect(files(page)).toHaveCount(1);
  await manager(page).getByRole("button", { name: "删除" }).click();
  await expect(confirm).toContainText("一直保留");
  await expect(confirm).toContainText("一份备份都没有了");
  await confirm.getByRole("button", { name: "删除" }).click();
  await expect(manager(page).getByText("这里还没有备份。")).toBeVisible();
  expect(readdirSync(disk)).toEqual([]);

  renameSync(disk, `${disk}-away`);
  await manager(page).getByRole("button", { name: "备份规则" }).click();
  await manager(page).getByRole("button", { name: "备份文件" }).click();
  await expect(manager(page).getByRole("alert")).toContainText("找不到这个文件夹");
  renameSync(`${disk}-away`, disk);
});

test("备份-32 在管理里直接恢复一份", async ({ page, program, disk }) => {
  await add(page, disk);
  const before = program.read().notes.length;
  const data = { id: "x", targetType: "card", targetId: "trip", content: "后来写的" };
  await page.request.post(`${program.url}/api/commands/add-note`, { data, headers: { origin: program.url } });
  await manage(page);
  await files(page).click();
  await page.getByRole("dialog", { name: "从备份恢复" }).getByRole("button", { name: "恢复", exact: true }).click();
  await expect(page.getByText("已从备份恢复")).toBeVisible();
  expect(program.read().notes).toHaveLength(before);
  await expect(manager(page)).toBeVisible();
});

test("设置-6 备份-30 备份-32 备份-33 清空以后，聚焦页能选这台电脑、服务或文件来恢复，服务的设置不变", async ({ page, program, disk }) => {
  await add(page, disk);
  const before = program.read().notes.length;
  const buffer = Buffer.from(makeBackup(emptyWorkspace(), DEFAULT_SETTINGS, NOW));
  await page.locator('input[type="file"]').setInputFiles({ name: "空的.json", mimeType: "application/json", buffer });
  await page.getByRole("dialog", { name: "从备份恢复" }).getByRole("button", { name: "恢复", exact: true }).click();
  await expect.poll(() => program.read().notes.length).toBe(0);
  await page.reload();
  await page.getByRole("button", { name: "从备份恢复" }).click();
  const picker = page.getByRole("dialog", { name: "选一份备份" });
  await expect(picker.getByText("恢复前自动存的")).toBeVisible();
  await expect(picker.getByRole("button", { name: "从文件选择" })).toBeVisible();
  await picker.getByRole("button", { name: "从哪里恢复" }).click();
  await page.getByRole("menuitemradio", { name: "文件夹" }).click();
  await expect(picker.getByText("已加密 · 这台电脑存的")).toBeVisible();
  await picker.getByRole("button", { name: "选这份" }).click();
  await page.getByRole("dialog", { name: "从备份恢复" }).getByRole("button", { name: "恢复", exact: true }).click();
  await expect(picker).toHaveCount(0);
  expect(program.read().notes).toHaveLength(before);
  await openTab(page);
  await expect(row(page, "文件夹")).toContainText("已备份");
});

test("备份-22 备份-31 换过密码后，旧的备份要填旧密码，填错了说明，不改数据", async ({ page, disk }) => {
  await add(page, disk);
  await row(page, "备份密码").getByRole("button", { name: "修改" }).click();
  const change = page.getByRole("dialog", { name: "修改备份密码" });
  for (const label of ["备份密码", "再填一遍"]) await change.getByLabel(label).fill("一个全新的备份密码");
  await change.getByRole("button", { name: "修改" }).click();
  await expect(change).toHaveCount(0);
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
  await manage(page);
  await manager(page).getByRole("button", { name: "立即备份" }).click();
  await expect(manager(page)).toContainText(/找不到这个文件夹.*再试/);
  await expect(files(page)).toHaveCount(0);
  await expect(manager(page).locator("p[role=alert]")).toContainText("找不到这个文件夹");
  await manager(page).getByRole("button", { name: "关闭" }).click();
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
