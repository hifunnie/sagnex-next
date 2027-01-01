import { describe, expect, it } from "vitest";
import type { Workspace } from "../model/workspace.ts";
import { sampleWorkspace } from "../testing.ts";
import { connectionOf } from "./matrix.ts";

/** 在样例上加一个和 t1、t2、t3 没有先后、但在同一条里的任务。 */
function workspace(): Workspace {
  const ws = sampleWorkspace();
  ws.tasks.push({ ...ws.tasks[2]!, id: "lone" });
  ws.softLinks = [];
  return ws;
}
const typeOf = (id: string) => (/^s\d/.test(id) ? "stream" : "task");
const look = (ws: Workspace, from: string, to: string) => {
  const found = connectionOf(ws, { type: typeOf(from), id: from }, { type: typeOf(to), id: to });
  return found && { kinds: found.kinds.join(" "), prefer: found.prefer };
};

describe("连接矩阵", () => {
  it("矩阵-1 表里每一格能做什么，还要符合先后和关联各自的规则", () => {
    const ws = workspace();
    // 已经有先后的两个任务：能再直接连，不能关联；倒过来会绕成一圈，什么都不能做。
    expect(look(ws, "t1", "t3")).toEqual({ kinds: "order", prefer: "order" });
    expect(look(ws, "t3", "t1")).toBeNull();
    // 同组里并排的分支可以关联。
    ws.hardLinks.push({ ...ws.hardLinks[0]!, toTaskId: "lone" });
    expect(look(ws, "t2", "lone")).toEqual({ kinds: "order soft", prefer: "order" });
    ws.hardLinks.pop();
    expect(look(ws, "t2", "lone")).toEqual({ kinds: "order soft", prefer: "order" });
    expect(look(ws, "t1", "t4")).toEqual({ kinds: "order soft", prefer: "soft" });
    expect(look(ws, "t1", "s1")).toBeNull();
    expect(look(ws, "t1", "s2")).toEqual({ kinds: "move soft", prefer: "move" });
    expect(look(ws, "s1", "t1")).toBeNull();
    expect(look(ws, "s1", "t4")).toEqual({ kinds: "take soft", prefer: "soft" });
    expect(look(ws, "s1", "s1")).toBeNull();
    expect(look(ws, "s1", "s2")).toEqual({ kinds: "merge soft", prefer: "soft" });
  });

  it("矩阵-2 默认的那种不能选时，选中另一种", () => {
    const ws = workspace();
    ws.softLinks = [{ ...sampleWorkspace().softLinks[0]!, fromType: "stream", fromId: "s1", toId: "s2" }];
    expect(look(ws, "s2", "s1")).toEqual({ kinds: "merge", prefer: "merge" });
  });

  it("矩阵-3 会合并成一条的，都不是默认", () => {
    const ws = workspace();
    expect([look(ws, "t1", "t4"), look(ws, "s2", "s1")].map((row) => row?.prefer)).toEqual(["soft", "soft"]);
  });

  it("矩阵-4 已归档的不能连，不同卡片之间只能建软关联", () => {
    const ws = workspace();
    ws.cards.push({ ...ws.cards[0]!, id: "c2" });
    ws.streams.push({ ...ws.streams[0]!, id: "s9", cardId: "c2" });
    ws.tasks.push({ ...ws.tasks[3]!, id: "t9", streamId: "s9" });
    for (const [from, to] of [["t1", "t9"], ["t1", "s9"], ["s1", "t9"], ["s1", "s9"]] as const) expect(look(ws, from, to)).toEqual({ kinds: "soft", prefer: "soft" });
    ws.streams[1]!.archivedAt = "2026-12-09T00:00:00.000Z";
    for (const to of ["t4", "s2"]) expect(look(ws, "t1", to)).toBeNull();
  });
});
