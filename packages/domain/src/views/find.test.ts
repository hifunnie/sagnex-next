import { describe, expect, it } from "vitest";
import { type Filter, NO_FILTER } from "../model/filter.ts";
import { sampleWorkspace } from "../testing.ts";
import { dueTasks } from "../rules/due-tasks.ts";
import { findCards } from "./find-cards.ts";
import { buildFocus } from "./focus.ts";
import { pastNews } from "./past-news.ts";
import { search } from "./search.ts";

const TODAY = "2026-12-30";
const ARCHIVED = "2026-12-20T00:00:00.000Z";

describe("查找", () => {
  it("归档-5 不在聚焦和截止提醒里，搜索、“过去”和选了已归档时能找到", () => {
    const ws = sampleWorkspace();
    ws.tasks[1]!.dueAt = TODAY;
    const seen = () => ({
      focused: buildFocus(ws).active.length + buildFocus(ws).paused.length,
      due: dueTasks(ws, TODAY, 14).length,
      open: findCards(ws, NO_FILTER, { today: TODAY, dueDays: 14 }).length,
      archived: findCards(ws, { ...NO_FILTER, archived: true }, { today: TODAY, dueDays: 14 }).length,
      found: search(ws, "幻灯片").length,
      past: pastNews(ws).length,
    });
    expect(seen()).toEqual({ focused: 1, due: 1, open: 1, archived: 0, found: 1, past: 4 });
    ws.cards[0]!.archivedAt = ARCHIVED;
    expect(seen()).toEqual({ focused: 0, due: 0, open: 0, archived: 1, found: 1, past: 4 });
  });

  it("同一类里满足一个就行，不同类要都满足", () => {
    const ws = sampleWorkspace();
    ws.tasks[1]!.dueAt = "2027-01-06";
    const fits = (filter: Partial<Filter>, dueDays = 14) => findCards(ws, { ...NO_FILTER, ...filter }, { today: TODAY, dueDays }).length === 1;
    expect(fits({ statuses: ["paused", "done"], priorities: ["normal"], tagIds: ["g1", "已删除"], due: "soon", keyword: "幻灯片" })).toBe(true);
    expect(fits({ statuses: ["done"] })).toBe(false);
    expect(fits({ priorities: ["high"] })).toBe(false);
    expect(fits({ due: "soon" }, 6)).toBe(false);
    expect(fits({ due: "overdue" })).toBe(false);
    expect(fits({ due: "none" })).toBe(false);
    expect(fits({ keyword: "没有这个词" })).toBe(false);
    ws.tasks[1]!.dueAt = "2026-12-29";
    expect([fits({ due: "overdue" }), fits({ due: "soon" })]).toEqual([true, true]);
    ws.tasks[1]!.dueAt = null;
    expect([fits({ due: "none" }), fits({ due: "soon" })]).toEqual([true, false]);
  });

  it("搜索几个词都要出现，不分大小写；长备注只显示命中的一段", () => {
    const ws = sampleWorkspace();
    ws.cards[0]!.description = "给主管看的 Demo 材料";
    ws.notes[0]!.content = `${"开头".repeat(20)}重点${"结尾".repeat(40)}`;
    expect(search(ws, "demo 主管").map(({ kind, text }) => `${kind} ${text}`)).toEqual(["card 年终总结：给主管看的 Demo 材料"]);
    expect(search(ws, "demo 没有")).toEqual([]);
    expect(search(ws, " ")).toEqual([]);
    expect(search(ws, "重点")[0]?.text).toMatch(/^….*重点.*…$/);
  });
});
