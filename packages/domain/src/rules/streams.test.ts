import { describe, expect, it } from "vitest";
import { sampleWorkspace } from "../testing.ts";
import { findProblems } from "./integrity.ts";
import { absorbStream, branchOf, joinProblem, linkProblem, splitGroup } from "./streams.ts";

const NOW = "2026-12-30T00:00:00.000Z";

describe("能不能连成先后", () => {
  it("连接-1 说明不能连的原因", () => {
    const ws = sampleWorkspace();
    ws.cards.push({ ...ws.cards[0]!, id: "c2" });
    ws.streams.push({ ...ws.streams[0]!, id: "s9", cardId: "c2" });
    ws.tasks.push({ ...ws.tasks[3]!, id: "t9", streamId: "s9" });
    expect(linkProblem(ws, "t1", "t4")).toBeNull();
    expect(linkProblem(ws, "t1", "t3")).toBeNull();
    expect(linkProblem(ws, "t1", "无")).toContain("不在了");
    expect(linkProblem(ws, "t1", "t9")).toContain("同一张卡片");
    expect(linkProblem(ws, "t1", "t2")).toContain("已经连好");
    expect(linkProblem(ws, "t3", "t1")).toContain("一圈");
    expect(linkProblem(ws, "t1", "t1")).toContain("一圈");
    ws.streams[1]!.archivedAt = NOW;
    expect(linkProblem(ws, "t1", "t4")).toContain("请先恢复");
  });
});

/** s2 改成：订酒店 → 写攻略 → 打印，买保险 → 打印；另有一个买地图。 */
function trip() {
  const ws = sampleWorkspace();
  ws.tasks = [...ws.tasks.slice(0, 3), ...["hotel", "guide", "print", "insure", "map"].map((id) => ({ ...ws.tasks[3]!, id }))];
  const link = (fromTaskId: string, toTaskId: string) => ({ ...ws.hardLinks[0]!, fromTaskId, toTaskId });
  ws.hardLinks = [...ws.hardLinks, link("hotel", "guide"), link("guide", "print"), link("insure", "print")];
  ws.softLinks = [];
  return ws;
}
let made = 0;
const change = { now: NOW, newId: () => `new${(made += 1)}` };
const pairs = (rows: readonly { fromTaskId: string; toTaskId: string }[]) => rows.map((row) => `${row.fromTaskId}-${row.toTaskId}`);

describe("接到一起和单独成一条", () => {
  it("连接-2 一枝是这个任务和它后面的全部任务，从外面指进来的都要断开", () => {
    const ws = trip();
    const guide = branchOf(ws, "guide");
    expect([...guide.ids]).toEqual(["guide", "print"]);
    expect([pairs(guide.cut), guide.empties]).toEqual([["hotel-guide", "insure-print"], false]);
    expect(branchOf(sampleWorkspace(), "t4")).toMatchObject({ cut: [], empties: true });
    expect(branchOf(sampleWorkspace(), "t1").empties).toBe(true);
  });

  it("连接-6 整条接到任务后面：第一批任务都接上，说明每条线都有，里面的先后不变", () => {
    const ws = trip();
    const after = absorbStream(ws, "s2", { type: "task", id: "t3" }, change, "先有计划");
    expect(after.streams.map((row) => row.id)).toEqual(["s1"]);
    expect(after.tasks.every((row) => row.streamId === "s1")).toBe(true);
    const added = after.hardLinks.slice(ws.hardLinks.length);
    expect(after.hardLinks.slice(0, ws.hardLinks.length)).toEqual(ws.hardLinks);
    expect(pairs(added)).toEqual(["t3-hotel", "t3-insure", "t3-map"]);
    expect(added.every((row) => row.description === "先有计划")).toBe(true);
    expect(findProblems(after)).toEqual([]);
    expect(absorbStream(ws, "s2", { type: "stream", id: "s1" }, change).hardLinks).toEqual(ws.hardLinks);
    expect(absorbStream(ws, "无", { type: "stream", id: "s1" }, change)).toBe(ws);
  });

  it("连接-7 节点消失时，名称和说明合成一条备注，原来的备注和软关联都转过去", () => {
    const ws = trip();
    Object.assign(ws.streams[1]!, { title: "准备", description: "出发前弄好" });
    ws.notes.push({ ...ws.notes[0]!, id: "n2", targetType: "stream", targetId: "s2" });
    ws.softLinks = [{ ...sampleWorkspace().softLinks[0]!, id: "l2", fromType: "stream", fromId: "s2", toType: "card", toId: "c1" }];
    for (const into of [{ type: "task", id: "t3" }, { type: "stream", id: "s1" }] as const) {
      const after = absorbStream(ws, "s2", into, change);
      const notes = after.notes.filter((row) => row.targetType === into.type && row.targetId === into.id);
      expect(notes.map((row) => row.content)).toEqual(["第三页待确认", "来自任务流“准备”\n出发前弄好"]);
      expect(after.softLinks).toMatchObject([{ id: "l2", fromType: into.type, fromId: into.id }]);
      expect(after.streams[0]).toEqual(ws.streams[0]);
      expect(findProblems(after)).toEqual([]);
    }
    // 没有名称的直接用这个名称，只有说明变成备注。
    ws.streams[0]!.title = null;
    const named = absorbStream(ws, "s2", { type: "stream", id: "s1" }, change);
    expect([named.streams[0]?.title, named.notes.at(-1)?.content]).toEqual(["准备", "出发前弄好"]);
    // 什么都没写的不留备注；没有任务的只转内容。
    expect(absorbStream(sampleWorkspace(), "s2", { type: "task", id: "t1" }, change).notes).toHaveLength(1);
    ws.tasks = ws.tasks.slice(0, 3);
    ws.hardLinks = ws.hardLinks.slice(0, 2);
    expect(absorbStream(ws, "s2", { type: "task", id: "t1" }, change).hardLinks).toEqual(ws.hardLinks);
  });

  it("关联-4 合并后重复的、指向自己的、和自己任务的软关联去掉", () => {
    const ws = sampleWorkspace();
    const soft = ws.softLinks[0]!;
    // 合并后 t4 和 t1 仍没有先后，可以留着。
    ws.softLinks.push({ ...soft, id: "l2", fromId: "t4", toType: "task", toId: "t1" });
    ws.softLinks.push({ ...soft, id: "l3", fromType: "stream", fromId: "s2", toId: "s1" });
    ws.softLinks.push({ ...soft, id: "l4", fromType: "card", fromId: "c1", toId: "s1" });
    // 方向相反，合并后和 l4 是同一个关联
    ws.softLinks.push({ ...soft, id: "l5", fromType: "stream", fromId: "s2", toType: "card", toId: "c1" });
    const kept = (into: Parameters<typeof absorbStream>[2]) => absorbStream(ws, into.id === "s2" ? "s1" : "s2", into, change).softLinks.map((row) => row.id);
    expect(kept({ type: "stream", id: "s2" })).toEqual(["l2", "l4"]);
    // 接到 t1 后面：t4 排在它后面了，s2 和 s1 的关联变成任务和自己的任务流。
    expect(kept({ type: "task", id: "t1" })).toEqual(["l4", "l5"]);
  });

  it("流-4 流-8 只能连同一张卡片里没归档的另一条", () => {
    const ws = sampleWorkspace();
    const problem = (from: string, to: string) => joinProblem(ws, { type: "stream", id: from }, { type: to.startsWith("t") ? "task" : "stream", id: to });
    expect([problem("s1", "s2"), problem("s1", "t4")]).toEqual([null, null]);
    expect(problem("s1", "s1")).toContain("自己");
    expect(problem("s1", "t1")).toContain("本来就在");
    expect(problem("s1", "无")).toContain("不在了");
    ws.cards.push({ ...ws.cards[0]!, id: "c2" });
    ws.streams.push({ ...ws.streams[0]!, id: "s9", cardId: "c2" });
    expect(problem("s1", "s9")).toContain("同一张卡片");
    ws.streams[1]!.archivedAt = NOW;
    expect(problem("s1", "s2")).toContain("请先恢复");
  });

  it("流-5 单独成一条时，连在一起的跟着走；整条都连着时不能拆", () => {
    const ws = sampleWorkspace();
    expect(splitGroup(ws, "t2")).toBeNull();
    expect(splitGroup(ws, "t4")).toBeNull();
    ws.hardLinks.shift();
    expect([splitGroup(ws, "t1"), splitGroup(ws, "t3")?.toSorted()]).toEqual([["t1"], ["t2", "t3"]]);
  });
});
