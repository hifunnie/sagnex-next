import type { PastStatus } from "@sagnex/domain";
import { describe, expect, it } from "vitest";
import { attentionOf, cardClear, goalOf, isLinkShown, type StageView } from "./goal";
import { layoutTime } from "./layout";

const card = (id: string, ...ids: string[]) => ({ id, title: id, lanes: [{ ids, links: ids.slice(1).map((to, index) => ({ from: ids[index] ?? "", to })) }] });
const layout = layoutTime([card("忙", "a", "b", "c", "d"), card("停", "e"), card("闲", "f", "g")], 1.6);
const status = new Map<string, PastStatus>([["a", "done"], ["b", "in_progress"], ["c", "todo"], ["d", null], ["e", "paused"], ["f", "done"], ["g", "todo"]]);
const VIEW: StageView = { layout, titles: new Map(), status, hints: new Map(), lines: [], linked: new Set(), chosen: null, near: new Set(), mark: null, whole: false, speed: 1, jumps: 0 };
const look = (change: Partial<StageView> = {}, focused: string | null = null) => {
  const view = { ...VIEW, ...change };
  const attention = attentionOf(view, focused);
  const { shownOf } = goalOf(view, attention, 1);
  const between = (one: string, two: string) => isLinkShown(attention, { id: "", text: null, ends: [{ cardId: one, taskId: null, name: "" }, { cardId: two, taskId: null, name: "" }] });
  return { task: (id: string) => shownOf(id, status.get(id) ?? null), card: (id: string) => cardClear(view, attention, id), between };
};

describe("过去：只突出活跃的", () => {
  it("过去-14 正在进行和已暂停的清楚，已完成和待开始的变淡，那时还没有的不显示", () => {
    const { task } = look();
    expect([task("b"), task("e")]).toEqual([1, 1]);
    for (const id of ["a", "c", "f"]) expect(task(id)).toBeCloseTo(0.35);
    expect(task("d")).toBe(0);
  });

  it("过去-14 没有活跃任务的卡片变淡；两边都活跃的虚线才显示", () => {
    const { card, between } = look();
    expect([card("忙"), card("停")]).toEqual([1, 1]);
    expect(card("闲")).toBeLessThan(1);
    expect([between("忙", "停"), between("忙", "闲")]).toEqual([true, false]);
  });

  it("过去-14 字幕正说到的算活跃", () => {
    const { task, card } = look({ mark: { id: "f", key: "1" } });
    expect([task("f"), card("闲")]).toEqual([1, 1]);
    expect(task("g")).toBeLessThan(1);
  });

  it("过去-14 鼠标停在卡片上、只看这张、打开全貌时恢复清楚；只有全貌显示那时还没有的", () => {
    for (const { task, card, between } of [look({}, "闲"), look({ chosen: "闲" }), look({ whole: true })]) {
      expect([task("f"), task("g"), card("闲"), between("忙", "闲")]).toEqual([1, 1, 1, true]);
    }
    expect(look({}, "忙").task("d")).toBe(0);
    expect(look({ whole: true }).task("d")).toBeGreaterThan(0);
  });
});
