import { describe, expect, it } from "vitest";
import { sampleWorkspace } from "../testing.ts";
import { findProblems } from "./integrity.ts";
import { linkProblem, mergeStreams, splitStream } from "./streams.ts";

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

describe("合并和拆开任务流", () => {
  it("连接-2 关联-4 合并时任务、备注、软关联一起移过去，不成立的软关联去掉", () => {
    const ws = sampleWorkspace();
    const soft = ws.softLinks[0]!;
    ws.softLinks.push({ ...soft, id: "l2", fromId: "t4", toType: "task", toId: "t1" });
    ws.softLinks.push({ ...soft, id: "l3", fromType: "stream", fromId: "s2", toId: "s1" });
    ws.softLinks.push({ ...soft, id: "l4", fromType: "card", fromId: "c1", toId: "s1" });
    // 方向相反，合并后和 l4 是同一个关联
    ws.softLinks.push({ ...soft, id: "l5", fromType: "stream", fromId: "s2", toType: "card", toId: "c1" });
    ws.notes.push({ ...ws.notes[0]!, id: "n2", targetType: "stream", targetId: "s2" });
    const merged = mergeStreams(ws, "s2", "s1", NOW);
    expect(merged.streams.map(({ id, title }) => [id, title])).toEqual([["s2", "汇报材料"]]);
    expect(new Set(merged.tasks.map((task) => task.streamId))).toEqual(new Set(["s2"]));
    expect(merged.softLinks.map((row) => row.id)).toEqual(["l1", "l4"]);
    const kept = mergeStreams(ws, "s1", "s2", NOW);
    expect(kept.notes.find((note) => note.id === "n2")?.targetId).toBe("s1");
    kept.hardLinks = [...kept.hardLinks, { fromTaskId: "t3", toTaskId: "t4", createdAt: NOW }];
    expect(findProblems(kept)).toEqual([]);
    expect(mergeStreams(ws, "s1", "无", NOW)).toBe(ws);
  });

  it("连接-4 断开后多的一边留下，一样多时留下指定的一边", () => {
    const ws = sampleWorkspace();
    const options = { streamId: "s1", now: NOW, newId: () => "新" };
    expect(splitStream(ws, options)).toBe(ws);
    ws.hardLinks = ws.hardLinks.filter((link) => link.toTaskId !== "t2");
    const split = splitStream(ws, options);
    expect(split.tasks.filter((task) => task.streamId === "新").map((task) => task.id)).toEqual(["t1"]);
    expect(findProblems(split)).toEqual([]);
    ws.tasks = ws.tasks.filter((task) => task.id !== "t3");
    ws.hardLinks = [];
    expect(splitStream(ws, { ...options, stayId: "t2" }).tasks.find((task) => task.id === "t2")?.streamId).toBe("s1");
  });
});
