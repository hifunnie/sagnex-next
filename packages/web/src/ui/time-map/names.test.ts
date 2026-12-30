import type { PastStatus } from "@sagnex/domain";
import { describe, expect, it } from "vitest";
import { layoutTime } from "./layout";
import { namedTasks, spokenRoom } from "./names";

const chain = (...ids: string[]) => ({ ids, links: ids.slice(1).map((to, index) => ({ from: ids[index] ?? "", to })) });
const { nodes, plots } = layoutTime([{ id: "card", title: "card", lanes: [chain("a", "b", "c"), chain("d", "e")] }], 1.6);
const doing = (...ids: string[]) => new Map<string, PastStatus>(ids.map((id) => [id, "in_progress"]));
const named = (status: ReadonlyMap<string, PastStatus>, zoom: number, spoken: string | null = null) => [...namedTasks(nodes, (id) => status.get(id) === "in_progress", spoken, zoom)].toSorted();

describe("过去：名称", () => {
  it("过去-3 放得下才写名称，缩小后只剩圆点；没在进行的不写", () => {
    expect(named(doing("b", "d"), 1)).toEqual(["b", "d"]);
    expect(named(doing("b", "d"), 0.35)).toEqual([]);
    expect(named(new Map<string, PastStatus>([["b", "paused"], ["d", "done"]]), 1)).toEqual([]);
  });

  it("过去-3 前后两个都在进行，挤不下时都不写，放大后都写", () => {
    expect(named(doing("a", "b"), 0.7)).toEqual([]);
    expect(named(doing("a", "b"), 1.2)).toEqual(["a", "b"]);
  });

  it("过去-3 字幕正说到的总是写，不管什么状态、缩得多小；名称不伸出画面", () => {
    expect(named(new Map<string, PastStatus>([["c", "done"]]), 0.3, "c")).toEqual(["c"]);
    expect(spokenRoom(700, 1400)).toBe(240);
    expect(spokenRoom(100, 1400)).toBeLessThan(170);
  });

  it("过去-3 卡片名称和第一行任务隔开，缩到三成也压不到", () => {
    const first = Math.min(...[...nodes.values()].map((node) => node.y));
    expect((first - (plots[0]?.titleAt.y ?? 0)) * 0.32).toBeGreaterThan(17);
  });
});
