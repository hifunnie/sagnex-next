import { describe, expect, it } from "vitest";
import type { Workspace } from "../model/workspace.ts";
import { sampleWorkspace } from "../testing.ts";
import { listCards, lookAtCard, lookBack, searchFor } from "./look.ts";
import { buildToday } from "./today.ts";

const TODAY = "2026-12-10";
const at = (day: number) => new Date(2026, 11, day, 9).toISOString();
const titles = (rows: { title: string }[]) => rows.map((row) => row.title);

/** 样例里再加一张已归档的卡片，里面有一个进行中、已逾期的任务。 */
function withArchived(): Workspace {
  const ws = sampleWorkspace();
  ws.cards.push({ ...ws.cards[0]!, id: "c2", title: "旧卡片", archivedAt: at(5) });
  ws.streams.push({ ...ws.streams[1]!, id: "s9", cardId: "c2" });
  ws.tasks.push({ ...ws.tasks[3]!, id: "t9", streamId: "s9", title: "旧任务", status: "in_progress", dueAt: "2026-12-01" });
  return ws;
}

describe("今日近况", () => {
  it("接口-4 进行中的、能开始的、暂停的原因，不含已归档的", () => {
    const ws = withArchived();
    ws.tasks[3]!.status = "in_progress";
    const view = buildToday(ws, TODAY, 14);
    expect(view.active).toMatchObject([{ title: "年终总结", tags: ["工作"], progress: "1/4", doing: [{ title: "列出目标" }] }]);
    // “彩排”前面的“制作幻灯片”还没做完，不能开始。
    expect(view.active[0]?.canStart).toEqual([]);
    expect(view.paused).toMatchObject([{ title: "制作幻灯片", stream: "汇报材料", reason: "等数据" }]);
    ws.tasks[1]!.status = "done";
    expect(titles(buildToday(ws, TODAY, 14).active[0]!.canStart)).toEqual(["彩排"]);
  });

  it("接口-4 逾期、快到期、昨天和今天做完的", () => {
    const ws = withArchived();
    ws.tasks[1]!.dueAt = "2026-12-09";
    ws.tasks[2]!.dueAt = "2026-12-24";
    ws.tasks[3]!.dueAt = "2026-12-25";
    ws.tasks[0]!.completedAt = at(9);
    const view = buildToday(ws, TODAY, 14);
    expect([view.overdue, view.dueSoon, view.finished].map(titles)).toEqual([["制作幻灯片"], ["彩排"], ["收集数据"]]);
    ws.tasks[0]!.completedAt = at(8);
    expect(buildToday(ws, TODAY, 14).finished).toEqual([]);
  });

  it("接口-4 进行中但 7 天没动过的，写过备注就不算", () => {
    const ws = sampleWorkspace();
    Object.assign(ws.tasks[3]!, { status: "in_progress", createdAt: at(3) });
    expect(buildToday(ws, TODAY, 14).quiet).toMatchObject([{ title: "列出目标", days: 7 }]);
    ws.notes.push({ ...ws.notes[0]!, id: "n2", targetId: "t4", createdAt: at(4) });
    expect(buildToday(ws, TODAY, 14).quiet).toEqual([]);
  });
});

describe("查看", () => {
  const all = { statuses: [], tags: [], archived: false };

  it("接口-5 全部卡片，可按状态、标签和归档筛选", () => {
    const ws = withArchived();
    expect(listCards(ws, all, TODAY)).toEqual([{ id: "c1", title: "年终总结", status: "paused", progress: "1/4", tags: ["工作"] }]);
    expect(titles(listCards(ws, { ...all, archived: true }, TODAY))).toEqual(["旧卡片"]);
    expect(listCards(ws, { ...all, statuses: ["done"] }, TODAY)).toEqual([]);
    expect(listCards(ws, { ...all, tags: [" 工作 "] }, TODAY)).toHaveLength(1);
    expect(() => listCards(ws, { ...all, tags: ["家庭"] }, TODAY)).toThrow("现有的标签：工作");
  });

  it("接口-6 搜索最多给 30 条，说明一共多少条", () => {
    const ws = sampleWorkspace();
    for (let n = 0; n < 40; n += 1) ws.notes.push({ ...ws.notes[0]!, id: `x${n}`, content: "同一句" });
    const { total, hits } = searchFor(ws, { query: "同一句" });
    expect([total, hits.length]).toEqual([40, 30]);
    expect(hits[0]).toEqual({ kind: "note", text: "同一句", on: "制作幻灯片", type: "task", id: "t2", card: "年终总结", cardId: "c1" });
  });

  it("接口-7 卡片详情有任务流、先后、备注、关联和 rev", () => {
    const view = lookAtCard(sampleWorkspace(), "c1");
    expect(view).toMatchObject({ id: "c1", rev: 1, title: "年终总结", tags: ["工作"], progress: "1/4" });
    expect(view.streams[0]).toMatchObject({ id: "s1", related: [{ type: "task", id: "t4", title: "列出目标", reason: "有关" }] });
    expect(view.streams[0]?.tasks[1]).toMatchObject({ id: "t2", rev: 1, after: ["t1"], reason: "等数据", notes: [{ content: "第三页待确认" }] });
    expect(() => lookAtCard(sampleWorkspace(), "没有")).toThrow("已经不在了");
  });

  it("接口-8 发生过的事按日期取，超过 100 条时给最近的", () => {
    const ws = sampleWorkspace();
    const look = (from?: string, to?: string) => lookBack(ws, { from, to }, TODAY);
    expect(look()).toMatchObject({ from: "2026-12-03", to: TODAY, total: 2 });
    expect(look("2026-12-02", "2026-12-02").items).toMatchObject([
      { card: "年终总结", on: "收集数据", status: "in_progress" },
      { card: "年终总结", on: "制作幻灯片", note: "第三页待确认" },
    ]);
    expect(() => look("2026-12-05", "2026-12-04")).toThrow("不能晚于");
    for (let n = 0; n < 120; n += 1) ws.notes.push({ ...ws.notes[0]!, id: `x${n}`, content: `第 ${n} 条`, createdAt: at(8) });
    const { total, items } = look();
    expect([total, items.length]).toEqual([122, 100]);
    expect(items.at(-1)).toMatchObject({ note: "第 119 条" });
  });
});
