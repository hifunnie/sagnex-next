import { expect } from "@playwright/test";
import type { Workspace } from "@sagnex/domain";
import { many } from "../tools/smooth/many.ts";
import { button } from "./card-page.ts";
import { test } from "./program.ts";

test("做一次操作只重新读一遍数据；别处改了也会读到", async ({ page, program }) => {
  let reads = 0;
  page.on("request", (request) => (reads += Number(request.url().endsWith("/api/workspace"))));
  await page.goto(program.url);
  const card = page.getByRole("article").filter({ hasText: "搭建个人博客" });
  await expect(card).toBeVisible();
  await page.waitForTimeout(300);
  reads = 0;
  await button(page, "设置").click();
  await page.getByRole("button", { name: "30 天" }).or(page.getByRole("radio", { name: "30 天" })).first().click();
  await expect(page.getByRole("status")).toBeVisible();
  await page.waitForTimeout(300);
  expect(reads).toBe(1);
  await page.request.post(`${program.url}/api/commands/add-note`, { headers: { origin: program.url }, data: { id: "elsewhere", targetType: "task", targetId: "page", content: "别处写的" } });
  await expect.poll(() => reads).toBe(2);
});

test("卡片很多时分批画，最后全部都在", async ({ page, program }) => {
  await page.route("**/api/workspace", async (route) => {
    const response = await route.fetch();
    const data = (await response.json()) as { workspace: Workspace };
    await route.fulfill({ response, json: { ...data, workspace: many(data.workspace, 20) } });
  });
  await page.goto(`${program.url}/all`);
  await expect(page.getByRole("main").getByRole("article").first()).toBeVisible();
  const said = Number((await page.getByText(/^共 \d+ 张卡片$/).textContent())!.replace(/\D/g, ""));
  expect(said).toBeGreaterThan(60);
  await expect(page.getByRole("main").getByRole("article")).toHaveCount(said);
});
