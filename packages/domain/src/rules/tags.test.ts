import { expect, it } from "vitest";
import { sampleWorkspace } from "../testing.ts";
import { softLinksOf, titleOf } from "./soft-links.ts";
import { tagKey } from "./tag-name.ts";
import { nextTagColor, pickedTags, pickTag, tagsOf } from "./tags.ts";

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

it("顶-4 当场加的标签自动选中，同名的选原来的；没选中的不新建", () => {
  const { tags } = sampleWorkspace();
  const none = { chosen: [], added: [] };
  expect(pickTag(tags, none, "x", "  ")).toBe(none);
  expect(pickTag(tags, none, "x", " 工作 ")).toEqual({ chosen: ["g1"], added: [] });
  const two = pickTag(tags, pickTag(tags, none, "x", " 旅行 "), "y", "美食");
  expect(two.added.map(({ name }) => name)).toEqual(["旅行", "美食"]);
  expect(new Set([tags[0], ...two.added].map((tag) => tag?.color)).size).toBe(3);
  expect(pickTag(tags, two, "z", "旅行")).toEqual(two);
  expect(pickedTags(tags, { ...two, chosen: ["g1", "y"] })).toEqual({ tagIds: ["g1", "y"], newTags: [two.added[1]] });
});

it("顶-4 选好以后，别处刚建了同名的就用它；别处删掉的不再贴", () => {
  const { tags } = sampleWorkspace();
  const pick = pickTag(tags, { chosen: ["g1"], added: [] }, "x", "旅行");
  expect(pickedTags([{ ...tags[0]!, id: "g9", name: "旅行" }], pick)).toEqual({ tagIds: ["g9"], newTags: [] });
});
