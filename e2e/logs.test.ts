import { readFileSync } from "node:fs";
import { expect, type Page } from "@playwright/test";
import { test } from "./program.ts";

const settings = (page: Page) => page.getByRole("dialog", { name: "设置" });
async function openLogs(page: Page) {
  await page.getByRole("button", { name: "设置", exact: true }).click();
  await settings(page).getByRole("button", { name: "日志", exact: true }).click();
}
/** 让页面里出一个没人处理的错。 */
const breakPage = (page: Page, text: string) =>
  page.evaluate((message) => void window.dispatchEvent(new ErrorEvent("error", { error: Object.assign(new TypeError(message), { stack: `TypeError: ${message}\n    at f (${location.origin}/assets/x.js:1:2)` }) })), text);

test("设置-10 日志-11 日志-14 页面出过的错合成一条，写明在哪里、几次，能看细节；不弹提示，没有小红点", async ({ page, program }) => {
  await page.goto(`${program.url}/all`);
  await openLogs(page);
  await expect(settings(page).getByText("没有出过错。")).toBeVisible();
  await page.keyboard.press("Escape");
  await breakPage(page, "“秘密计划”坏了");
  await breakPage(page, "“秘密计划”坏了");
  await expect.poll(async () => ((await (await page.request.get(`${program.url}/api/logs`)).json()) as { problems: { times: number }[] }).problems[0]?.times).toBe(2);
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "设置", exact: true })).toBeVisible();
  await openLogs(page);
  const row = settings(page).getByRole("group", { name: "页面出错" });
  await expect(row).toContainText("2 次");
  await expect(row).toContainText("在“全部”");
  await row.getByRole("button", { name: "细节" }).click();
  await expect(page.getByRole("dialog", { name: "页面出错" }).locator("pre")).toHaveText("TypeError：“…”坏了\nat f (/assets/x.js:1:2)");
});

test("日志-1 整页画不出来时，也记下原因", async ({ page, program }) => {
  await page.route("**/api/workspace", async (route) => {
    const res = await route.fetch();
    const body = (await res.json()) as { workspace: { tasks: unknown } };
    await route.fulfill({ json: { ...body, workspace: { ...body.workspace, tasks: null } } });
  });
  await page.goto(`${program.url}/all`);
  await expect(page.getByText("这一页出错了")).toBeVisible();
  await expect.poll(async () => (await (await page.request.get(`${program.url}/api/logs`)).json()) as object).toMatchObject({ problems: [{ place: "page", page: "all" }] });
});

test("日志-7 日志-12 日志-13 改留多久和记多细，导出和清空；重新启动后设置还在", async ({ page, program }) => {
  await page.goto(program.url);
  await openLogs(page);
  await settings(page).getByRole("button", { name: "90 天" }).click();
  await settings(page).getByRole("button", { name: "详细" }).click();
  await expect(settings(page).getByRole("group", { name: "记多细" }).first()).toContainText("自动变回平常");
  const wait = page.waitForEvent("download");
  await settings(page).getByRole("button", { name: "导出", exact: true }).click();
  const file = await wait;
  expect(file.suggestedFilename()).toMatch(/^sagnex-日志-.*\.txt$/);
  expect(readFileSync(await file.path(), "utf8")).toContain('"kind":"start"');
  await settings(page).getByRole("button", { name: "清空", exact: true }).click();
  const before = program.read();
  await page.getByRole("dialog", { name: "清空日志" }).getByRole("button", { name: "清空", exact: true }).click();
  await expect(page.getByText("日志已清空")).toBeVisible();
  await expect(settings(page).getByRole("button", { name: "清空", exact: true })).toBeDisabled();
  expect(program.read()).toEqual(before);
  await program.stop();
  await program.start();
  await page.reload();
  await openLogs(page);
  for (const name of ["90 天", "详细"]) await expect(settings(page).getByRole("button", { name })).toHaveAttribute("aria-pressed", "true");
});

test("日志-2 详细时，页面卡住会记下来", async ({ page, program }) => {
  await page.goto(program.url);
  await page.request.post(`${program.url}/api/logs/settings`, { data: { detail: true }, headers: { origin: program.url } });
  const text = async () => {
    await page.evaluate(
      () =>
        new Promise<void>((done) => {
          setTimeout(() => {
            const end = performance.now() + 150;
            while (performance.now() < end);
            done();
          });
        }),
    );
    return (await page.request.get(`${program.url}/api/logs/file`)).text();
  };
  await expect.poll(text).toMatch(/"kind":"stuck","page":"focus","ms":1\d\d/);
});
