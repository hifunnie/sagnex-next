import { readFileSync } from "node:fs";
import { expect, type Page } from "@playwright/test";
import { DEFAULT_SETTINGS, type Workspace } from "@sagnex/domain";
import { makeBackup } from "../packages/server/src/backup/backup-file.ts";
import { test } from "./program.ts";
import { focusWorkspace, NOW } from "./workspace.ts";

test.beforeEach(async ({ page, program }) => {
  await page.goto(program.url);
});

const box = (page: Page) => page.getByRole("dialog", { name: "设置" });
const toast = (page: Page) => page.getByRole("status");
const problem = (page: Page) => page.getByRole("alert");
async function open(page: Page, tab: "偏好" | "标签" | "备份") {
  await page.getByRole("button", { name: "设置", exact: true }).click();
  await box(page).getByRole("button", { name: tab, exact: true }).click();
}
const tagRow = (page: Page, name: string) => box(page).getByRole("group", { name, exact: true });
/** 行和字段的先后不算内容 */
const sorted = (ws: Workspace) => Object.fromEntries(Object.entries(ws).map(([name, rows]) => [name, rows.map((row) => JSON.stringify(Object.entries(row).toSorted())).toSorted()]));
const settingsOf = async (page: Page, url: string) => ((await (await page.request.get(`${url}/api/workspace`)).json()) as { settings: object }).settings;

test("设置-1 截止提醒的天数改了立即生效，刷新后还在，可以撤销", async ({ page, program }) => {
  const due = page.getByRole("button", { name: /快到期/ });
  const before = await due.innerText();
  await open(page, "偏好");
  await box(page).getByRole("button", { name: "30 天" }).click();
  await expect(toast(page)).toContainText("设置已保存");
  expect(await settingsOf(page, program.url)).toMatchObject({ dueDays: 30 });
  await expect(due).not.toHaveText(before);
  await page.reload();
  await expect(due).not.toHaveText(before);
  await open(page, "偏好");
  await expect(box(page).getByRole("button", { name: "30 天" })).toHaveAttribute("aria-pressed", "true");
  await box(page).getByRole("button", { name: "7 天" }).click();
  await toast(page).getByRole("button", { name: "撤销" }).click();
  await expect(box(page).getByRole("button", { name: "30 天" })).toHaveAttribute("aria-pressed", "true");
});

test("设置-1 保存的筛选可以改名、删除，名称不能空着", async ({ page, program }) => {
  await open(page, "偏好");
  await expect(box(page).getByText("还没有。在“全部”里选好条件")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "全部", exact: true }).click();
  await page.getByRole("button", { name: "筛选", exact: true }).click();
  await page.getByRole("menuitemcheckbox", { name: "学习" }).click();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "保存这组筛选" }).click();
  await page.getByLabel("名称").fill("学习类");
  await page.getByRole("button", { name: "保存", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await open(page, "偏好");
  const name = box(page).getByLabel("筛选名称");
  await name.fill("正在学的");
  await name.press("Enter");
  await expect.poll(() => program.read().savedFilters.map((row) => row.name)).toEqual(["正在学的"]);
  await name.fill("  ");
  await name.press("Enter");
  await expect(problem(page)).toContainText("名称不能空着");
  await expect(name).toHaveValue("正在学的");
  await box(page).getByRole("button", { name: "删除筛选" }).click();
  await expect.poll(() => program.read().savedFilters.length).toBe(0);
  await toast(page).getByRole("button", { name: "撤销" }).click();
  await expect(name).toHaveValue("正在学的");
});

test("设置-2 标签新建、改名、换色、合并、删除，写明用在几张卡片上", async ({ page, program }) => {
  await open(page, "标签");
  await expect(tagRow(page, "学习")).toContainText("1 张卡片");
  await tagRow(page, "学习").getByRole("button", { name: "标签操作" }).click();
  await expect(page.getByRole("menuitem", { name: /合并到别的标签/ })).toContainText("没有别的标签");
  await page.keyboard.press("Escape");

  const add = box(page).getByLabel("新标签的名称");
  await add.fill("生活");
  await add.press("Enter");
  await expect(tagRow(page, "生活")).toContainText("0 张卡片");
  await expect(add).toHaveValue("");
  await add.fill(" 生活 ");
  await box(page).getByRole("button", { name: "添加" }).click();
  await expect(problem(page)).toContainText("已经有标签");
  await expect(add).toHaveValue(" 生活 ");

  await tagRow(page, "学习").getByRole("button", { name: "颜色：学习" }).click();
  await page.getByRole("menuitemradio", { name: "暖琥珀" }).click();
  await expect.poll(() => program.read().tags.find((tag) => tag.id === "study")?.color).toBe("amber");
  const name = tagRow(page, "学习").getByLabel("标签名称");
  await name.fill("读书");
  await name.press("Enter");
  await expect(tagRow(page, "读书")).toContainText("1 张卡片");

  await tagRow(page, "读书").getByRole("button", { name: "标签操作" }).click();
  await page.getByRole("menuitem", { name: "合并到别的标签" }).click();
  await page.getByRole("menuitem", { name: /生活/ }).click();
  await expect(tagRow(page, "生活")).toContainText("1 张卡片");
  await expect(tagRow(page, "读书")).toHaveCount(0);
  await tagRow(page, "生活").getByRole("button", { name: "标签操作" }).click();
  await page.getByRole("menuitem", { name: /删除标签/ }).click();
  await expect(box(page).getByText("还没有标签")).toBeVisible();
  expect(program.read().cardTags).toEqual([]);
  expect(program.read().cards).toHaveLength(5);
  await toast(page).getByRole("button", { name: "撤销" }).click();
  await expect(tagRow(page, "生活")).toContainText("1 张卡片");
});

test("设置-2 合并时，“全部”里正在用的筛选也改用留下的标签", async ({ page }) => {
  await page.getByRole("button", { name: "全部", exact: true }).click();
  await page.getByRole("button", { name: "筛选", exact: true }).click();
  await page.getByRole("menuitemcheckbox", { name: "学习" }).click();
  await page.keyboard.press("Escape");
  await open(page, "标签");
  await box(page).getByLabel("新标签的名称").fill("生活");
  await box(page).getByRole("button", { name: "添加" }).click();
  await tagRow(page, "学习").getByRole("button", { name: "标签操作" }).click();
  await page.getByRole("menuitem", { name: "合并到别的标签" }).click();
  await page.getByRole("menuitem", { name: /生活/ }).click();
  await expect(tagRow(page, "学习")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByText("已删除的标签")).toHaveCount(0);
  await expect(page.getByText("共 1 张卡片")).toBeVisible();
});

test("设置-3 补-4 导出后再恢复：先并排看数量，点“恢复”才替换，之前自动备份", async ({ page, program }) => {
  await open(page, "备份");
  const saving = page.waitForEvent("download");
  await box(page).getByRole("button", { name: "导出" }).click();
  const download = await saving;
  expect(download.suggestedFilename()).toBe("sagnex-备份-2026-12-30.json");
  const file = await download.path();
  expect((JSON.parse(readFileSync(file, "utf8")) as { workspace: Workspace }).workspace).toEqual(program.read());

  await box(page).getByRole("button", { name: "标签", exact: true }).click();
  await tagRow(page, "学习").getByRole("button", { name: "标签操作" }).click();
  await page.getByRole("menuitem", { name: /删除标签/ }).click();
  await expect.poll(() => program.read().tags.length).toBe(0);

  await box(page).getByRole("button", { name: "备份", exact: true }).click();
  const pick = async () => {
    await box(page).getByRole("button", { name: "选一份备份" }).click();
    await page.locator('input[type="file"]').setInputFiles(file);
  };
  await pick();
  const confirm = page.getByRole("dialog", { name: "从备份恢复" });
  await expect(confirm.getByRole("row", { name: "标签 0 1", exact: true })).toHaveAttribute("data-changed", "true");
  await expect(confirm.getByRole("row", { name: "卡片 5 5", exact: true })).not.toHaveAttribute("data-changed");
  await confirm.getByRole("button", { name: "取消" }).click();
  expect(program.read().tags).toEqual([]);

  await page.locator('input[type="file"]').setInputFiles(file);
  await confirm.getByRole("button", { name: "恢复", exact: true }).click();
  await expect(toast(page)).toContainText("原来的内容已自动备份");
  await expect(confirm).toHaveCount(0);
  expect(sorted(program.read())).toEqual(sorted(focusWorkspace()));
  expect(program.backups()).toEqual([expect.stringContaining("daily.json"), expect.stringContaining("before-import.json")]);
});

test("补-4 不是备份的文件说明原因；看数量时又改过，就不恢复", async ({ page, program }) => {
  await open(page, "备份");
  await box(page).getByRole("button", { name: "选一份备份" }).click();
  const input = page.locator('input[type="file"]');
  await input.setInputFiles({ name: "别的.json", mimeType: "application/json", buffer: Buffer.from("{}") });
  await expect(problem(page)).toContainText("不是 Sagnex 的备份文件");
  await expect(page.getByRole("dialog", { name: "从备份恢复" })).toHaveCount(0);

  const text = await (await page.request.get(`${program.url}/api/backup`)).body();
  await input.setInputFiles({ name: "备份.json", mimeType: "application/json", buffer: text });
  const confirm = page.getByRole("dialog", { name: "从备份恢复" });
  await expect(confirm).toBeVisible();
  const data = { id: "x", targetType: "card", targetId: "trip", content: "别处写的" };
  await page.request.post(`${program.url}/api/commands/add-note`, { data, headers: { origin: program.url } });
  await confirm.getByRole("button", { name: "恢复", exact: true }).click();
  await expect(problem(page)).toContainText("重新选择文件");
  await expect(confirm).toBeVisible();
  expect(program.read().notes).toHaveLength(3);
});

test("设置-4 动画和弹窗背景模糊互不影响，全站一起变，刷新后还在；模糊默认关", async ({ page }) => {
  const root = page.locator("html");
  const veil = () => box(page).evaluate((el) => getComputedStyle(el, "::backdrop").backdropFilter);
  await open(page, "偏好");
  const blur = box(page).getByRole("switch", { name: "弹窗背景模糊" });
  await expect(blur).toHaveAttribute("aria-checked", "false");
  await expect(box(page).getByText("配置低的电脑可能卡顿")).toBeVisible();
  expect(await veil()).toBe("none");
  await blur.click();
  await expect.poll(veil).toBe("blur(6px)");
  await expect(root).not.toHaveAttribute("data-calm");
  await box(page).getByRole("button", { name: "始终减少" }).click();
  await expect(root).toHaveAttribute("data-calm");
  await blur.click();
  await expect.poll(veil).toBe("none");
  await expect(root).toHaveAttribute("data-calm");
  await page.reload();
  await expect(root).toHaveAttribute("data-calm");
});

test.describe("一张卡片都没有", () => {
  test.use({ seed: "empty" });

  test("补-5 聚焦页说明怎么开始，可以新建第一张卡片", async ({ page, program }) => {
    await page.getByRole("button", { name: "新建第一张卡片" }).click();
    await page.getByLabel("名称").fill("学游泳");
    await page.getByRole("button", { name: "新建并打开" }).click();
    await expect(page.getByRole("heading", { name: "学游泳" })).toBeVisible();
    expect(program.read().cards).toHaveLength(1);
    for (const name of ["all", "past"]) await page.goto(`${program.url}/${name}`);
  });

  test("补-5 也可以直接从备份恢复，另外两页有说明", async ({ page, program }) => {
    for (const [name, text] of [["全部", "还没有卡片"], ["过去", "还没有可以回看的内容"]] as const) {
      await page.getByRole("button", { name, exact: true }).click();
      await expect(page.getByRole("heading", { name: text })).toBeVisible();
    }
    await page.getByRole("button", { name: "聚焦", exact: true }).click();
    const buffer = Buffer.from(makeBackup(focusWorkspace(), DEFAULT_SETTINGS, NOW));
    await page.getByRole("button", { name: "从备份恢复" }).click();
    await page.locator('input[type="file"]').setInputFiles({ name: "备份.json", mimeType: "application/json", buffer });
    await page.getByRole("dialog", { name: "从备份恢复" }).getByRole("button", { name: "恢复", exact: true }).click();
    await expect(page.getByRole("heading", { name: "正在进行" })).toBeVisible();
    expect(sorted(program.read())).toEqual(sorted(focusWorkspace()));
  });
});
