import { expect } from "@playwright/test";
import { button, dialog, undo } from "./card-page.ts";
import { test } from "./program.ts";

test.use({ seed: "detail" });

test("顶-3 顶-4 在主页面新建卡片，名称必填，完成后直接打开", async ({ page, program }) => {
  await page.goto(`${program.url}/all`);
  await button(page, "新建").click();
  const form = dialog(page, "新建卡片");
  await expect(form.getByRole("button", { name: "新建并打开" })).toBeDisabled();
  await form.getByRole("textbox", { name: "名称" }).fill("学做饭");
  await form.getByRole("textbox", { name: "说明，可以不写" }).fill("先学三道菜");
  await form.getByRole("button", { name: "学习" }).click();
  await form.getByRole("button", { name: "新建并打开" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "学做饭" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "还没有任务" })).toBeVisible();
  const { cards, cardTags, streams } = program.read();
  const made = cards.find((card) => card.title === "学做饭")!;
  expect(made.description).toBe("先学三道菜");
  expect(cardTags.filter((row) => row.cardId === made.id)).toHaveLength(1);
  expect(streams.filter((row) => row.cardId === made.id)).toHaveLength(0);
});

test("顶-4 新建卡片时当场加标签：自动选中，同名的选原来的，写了没按回车也算；一次撤销", async ({ page, program }) => {
  const before = program.read();
  await page.goto(`${program.url}/all`);
  await button(page, "新建").click();
  const form = dialog(page, "新建卡片");
  const chip = (name: string) => form.getByRole("group", { name: "标签" }).getByRole("button", { name, exact: true });
  const name = form.getByRole("textbox", { name: "新标签的名称" });
  await form.getByRole("textbox", { name: "名称", exact: true }).fill("学做饭");
  await chip("新标签").click();
  await name.fill("美食");
  await name.press("Enter");
  await expect(chip("美食")).toHaveAttribute("aria-pressed", "true");
  await expect(name).toBeFocused();
  await name.fill(" 学习 ");
  await name.press("Enter");
  await expect(chip("学习")).toHaveCount(1);
  await expect(chip("学习")).toHaveAttribute("aria-pressed", "true");
  await name.fill("不要的");
  await name.press("Escape");
  await expect(name).toHaveCount(0);
  await expect(form).toBeVisible();
  expect(program.read()).toEqual(before);
  await chip("新标签").click();
  await name.fill("周末");
  await form.getByRole("button", { name: "新建并打开" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "学做饭" })).toBeVisible();
  const { cards, cardTags, tags } = program.read();
  const made = cards.find((card) => card.title === "学做饭")!;
  const names = cardTags.filter((row) => row.cardId === made.id).map((row) => tags.find((tag) => tag.id === row.tagId)?.name);
  expect(names.toSorted()).toEqual(["周末", "学习", "美食"].toSorted());
  expect(tags).toHaveLength(before.tags.length + 2);
  await undo(page);
  expect(program.read()).toEqual(before);
});
