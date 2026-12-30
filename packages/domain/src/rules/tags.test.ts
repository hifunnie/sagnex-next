import { expect, it } from "vitest";
import { sampleWorkspace } from "../testing.ts";
import { softLinksOf, titleOf } from "./soft-links.ts";
import { tagKey } from "./tag-name.ts";
import { nextTagColor, tagsOf } from "./tags.ts";

it("标签-1 新标签用现在用得最少的颜色", () => {
  expect(nextTagColor([])).toBe("emerald");
  expect(nextTagColor([{ color: "emerald" }])).toBe("cerulean");
});

it("大小写和空格不同，也算同名标签", () => {
  expect(tagKey("  Side   Project ")).toBe("side project");
});

it("卡片上的标签按名称排", () => {
  const ws = sampleWorkspace();
  ws.tags.push({ ...ws.tags[0]!, id: "g2", name: "a" });
  ws.cardTags.push({ ...ws.cardTags[0]!, tagId: "g2" });
  expect(tagsOf(ws, "c1").map((tag) => tag.name)).toEqual(["a", "工作"]);
});

it("关联-1 两边都能看到软关联", () => {
  const ws = sampleWorkspace();
  const names = (type: "stream" | "task", id: string) => softLinksOf(ws, { type, id }).map(({ place }) => titleOf(place));
  expect(names("task", "t4")).toEqual(["汇报材料"]);
  expect(names("stream", "s1")).toEqual(["列出目标"]);
  expect(names("stream", "s2")).toEqual([]);
});
