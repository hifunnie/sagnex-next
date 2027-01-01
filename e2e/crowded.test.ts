import { expect } from "@playwright/test";
import { test } from "./program.ts";

test.use({ seed: "detail" });

test("抽屉-2 抽屉-4 内容很多、名称很长时，名称仍看得全，关闭按钮点得到", async ({ page, program }) => {
  const run = (name: string, data: object) => page.request.post(`${program.url}/api/commands/${name}`, { data, headers: { origin: program.url } });
  const title = "名称特别长的一条任务流，用来看看放不下的时候会不会把右边的按钮挤到外面去";
  expect((await run("update-stream", { id: "dev", from: { title: "开发上线" }, to: { title } })).ok()).toBe(true);
  for (let at = 0; at < 12; at += 1) await run("add-note", { id: `many-${at}`, targetType: "task", targetId: "page", content: `第 ${at + 1} 条\n第二行` });

  await page.goto(`${program.url}/cards/blog?task=page`);
  const drawer = page.getByRole("complementary");
  const name = drawer.getByRole("textbox", { name: "名称" });
  await expect(name).toHaveValue("写文章页模板");
  expect((await name.boundingBox())!.height).toBeGreaterThan(28);
  await expect(drawer.getByRole("region", { name: "所在的任务流" }).getByText(title)).toBeVisible();
  // 被别的东西盖住时，这一下点不到。
  await drawer.getByRole("button", { name: "关闭" }).click();
  await expect(drawer).toHaveCount(0);
});
