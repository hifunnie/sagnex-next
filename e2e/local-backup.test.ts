import { expect } from "@playwright/test";
import { test } from "./program.ts";

test("备份-42 备份-43 备份-44 这台电脑总在最前面，能管理文件和规则，没有连接、加密和只手动；能换回恢复前的内容", async ({ page, program }) => {
  await page.goto(program.url);
  await page.getByRole("button", { name: "设置", exact: true }).click();
  const settings = page.getByRole("dialog", { name: "设置" });
  await settings.getByRole("button", { name: "备份", exact: true }).click();
  const local = settings.getByRole("group", { name: "这台电脑", exact: true });
  const manager = page.getByRole("dialog", { name: "这台电脑", exact: true });
  const files = manager.getByRole("button", { name: "恢复", exact: true });
  await expect(local).toContainText(/本机.*backups.*已备份 · 1 份，共 .* · 每天管理$/);
  await expect(settings.getByText("最好点“添加”")).toBeVisible();
  const before = program.read().notes.length;
  const data = { id: "x", targetType: "card", targetId: "trip", content: "后来写的" };
  await page.request.post(`${program.url}/api/commands/add-note`, { data, headers: { origin: program.url } });
  await local.getByRole("button", { name: "管理" }).click();
  await expect(manager.getByRole("button", { name: "连接", exact: true })).toHaveCount(0);
  await files.click();
  await page.getByRole("dialog", { name: "从备份恢复" }).getByRole("button", { name: "恢复", exact: true }).click();
  await expect.poll(() => program.read().notes.length).toBe(before);
  await expect(files).toHaveCount(2);
  await expect(manager.getByText("恢复前自动存的")).toBeVisible();
  await expect(manager.getByRole("button", { name: "一直保留" })).toHaveCount(1);
  await files.first().click();
  await page.getByRole("dialog", { name: "从备份恢复" }).getByRole("button", { name: "恢复", exact: true }).click();
  await expect.poll(() => program.read().notes.length).toBe(before + 1);

  await manager.getByRole("button", { name: "备份规则" }).click();
  await expect(manager.getByRole("group", { name: "加密", exact: true })).toHaveCount(0);
  await manager.getByRole("group", { name: "多久备份一次", exact: true }).getByRole("button").click();
  await expect(page.getByRole("menuitemradio", { name: "只手动" })).toHaveCount(0);
  await page.getByRole("menuitemradio", { name: "每小时", exact: true }).click();
  await manager.getByRole("button", { name: "关闭" }).click();
  await expect(local).toContainText("每小时");
});
