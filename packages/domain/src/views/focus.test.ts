import { describe, expect, it } from "vitest";
import type { Workspace } from "../model/workspace.ts";
import { sampleWorkspace } from "../testing.ts";
import { buildFocus, neighborsOf } from "./focus.ts";
import { latestReason, notesOf } from "./task-details.ts";

const T9 = "2026-12-09T00:00:00.000Z";
const ids = (rows: { id: string }[]) => rows.map((row) => row.id);

/** 再加一张只有一个任务的卡片。 */
function addCard(ws: Workspace, id: string, change: Partial<Workspace["tasks"][0]>, archivedAt: string | null = null) {
  ws.cards.push({ ...ws.cards[0]!, id, title: id, archivedAt });
  ws.streams.push({ ...ws.streams[0]!, id: `${id}-s`, cardId: id });
  ws.tasks.push({ ...ws.tasks[3]!, id: `${id}-t`, streamId: `${id}-s`, status: "in_progress", ...change });
}

describe("聚焦", () => {
  it("聚焦-1 只有进行中或已暂停任务的卡片，按卡片状态分两区，不含已归档的", () => {
    const ws = sampleWorkspace();
    addCard(ws, "做着", {});
    addCard(ws, "没开始", { status: "todo" });
    addCard(ws, "做完", { status: "done", completedAt: T9 });
    addCard(ws, "归档", {}, T9);
    const { active, paused } = buildFocus(ws);
    expect([active, paused].map((rows) => rows.map(({ card }) => card.id))).toEqual([["做着"], ["c1"]]);
    expect(paused[0]).toMatchObject({ summary: { done: 1, total: 4 }, tags: [{ name: "工作" }] });
    ws.streams[0]!.archivedAt = T9;
    expect(buildFocus(ws).paused).toEqual([]);
  });

  it("聚焦-2 高优的排前面，其余按最近动过，普通和低优不分先后", () => {
    const ws = sampleWorkspace();
    addCard(ws, "a", { priority: "low" });
    addCard(ws, "b", { priority: "high" });
    addCard(ws, "c", { priority: "normal" });
    addCard(ws, "d", { priority: "high" });
    for (const [id, createdAt] of [["a", T9], ["d", T9]] as const) ws.notes.push({ ...ws.notes[0]!, id: `n${id}`, targetType: "card", targetId: id, createdAt });
    expect(buildFocus(ws).active.map(({ card }) => card.id)).toEqual(["d", "b", "a", "c"]);
  });

  it("聚焦-9 先选进行中的任务流和任务，再选已暂停的", () => {
    const ws = sampleWorkspace();
    ws.tasks[2]!.status = "in_progress";
    ws.tasks[3]!.status = "paused";
    const [card] = buildFocus(ws).active;
    expect(card!.streams.map(({ stream, tasks }) => [stream.id, ids(tasks)])).toEqual([["s1", ["t3", "t2"]], ["s2", ["t4"]]]);
  });

  it("聚焦-8 原因取最近一次变化的，那次没写就不显示更早的", () => {
    const ws = sampleWorkspace();
    expect(latestReason(ws, "t2")).toBe("等数据");
    ws.statusEvents = [...ws.statusEvents, { ...ws.statusEvents[2]!, id: "e9", seq: 2, fromStatus: "paused", toStatus: "in_progress", desc: null }];
    expect(latestReason(ws, "t2")).toBeNull();
    expect(latestReason(ws, "t3")).toBeNull();
  });

  it("前后的任务和备注", () => {
    const ws = sampleWorkspace();
    ws.hardLinks.push({ ...ws.hardLinks[0]!, toTaskId: "t3" });
    expect(ids(neighborsOf(ws, "t1").after)).toEqual(["t2", "t3"]);
    expect(ids(neighborsOf(ws, "t3").before)).toEqual(["t2", "t1"]);
    ws.notes.push({ ...ws.notes[0]!, id: "n2", createdAt: T9 }, { ...ws.notes[0]!, id: "n3", createdAt: T9 });
    expect(ids(notesOf(ws, "task", "t2"))).toEqual(["n3", "n2", "n1"]);
  });
});
