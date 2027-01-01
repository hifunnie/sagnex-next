import { describe, expect, it } from "vitest";
import { type Workspace, workspaceSchema } from "../model/workspace.ts";
import { sampleWorkspace } from "../testing.ts";
import { findProblems } from "./integrity.ts";

const CASES: [string, (ws: Workspace) => unknown, string][] = [
  ["编号重复", (ws) => ws.cards.push(ws.cards[0]!), "卡片编号重复"],
  ["标签重名", (ws) => ws.tags.push({ ...ws.tags[0]!, id: "g2" }), "标签名称重复"],
  ["任务流没有卡片", (ws) => (ws.streams[0]!.cardId = "无"), "指向不存在的内容"],
  ["软关联的一端不存在", (ws) => (ws.softLinks[0]!.toId = "无"), "指向不存在的内容"],
  ["备注没有对象", (ws) => (ws.notes[0]!.targetId = "无"), "指向不存在的内容"],
  ["状态记录缺一条", (ws) => ws.statusEvents.shift(), "序号不连续"],
  ["状态接不上", (ws) => (ws.statusEvents[1]!.fromStatus = "paused"), "前后状态接不上"],
  ["时间倒退", (ws) => (ws.statusEvents[1]!.occurredAt = "2026-12-01T09:00:00.000Z"), "时间倒退"],
  ["任务状态与记录不符", (ws) => (ws.tasks[2]!.status = "in_progress"), "现在的状态不一致"],
  ["完成时间与记录不符", (ws) => (ws.tasks[0]!.completedAt = null), "完成时间不一致"],
  ["硬连接跨任务流", (ws) => (ws.hardLinks[1]!.toTaskId = "t4"), "跨了任务流"],
  ["先后绕圈", (ws) => ws.hardLinks.push({ ...ws.hardLinks[0]!, fromTaskId: "t3", toTaskId: "t1" }), "绕成了一圈"],
  ["软关联连接有先后的任务", (ws) => Object.assign(ws.softLinks[0]!, { fromId: "t1", toType: "task", toId: "t3" }), "已经有先后"],
  ["软关联反过来又有一条", (ws) => ws.softLinks.push({ ...ws.softLinks[0]!, id: "l2", fromType: "stream", fromId: "s1", toType: "task", toId: "t4" }), "软关联重复"],
];

describe("数据完整性", () => {
  it("正常数据没有问题，也符合格式定义", () => {
    expect(findProblems(sampleWorkspace())).toEqual([]);
    expect(workspaceSchema.parse(sampleWorkspace())).toEqual(sampleWorkspace());
  });

  it("流-0 一条任务流里的任务可以没有先后，它们之间也可以有软关联", () => {
    const ws = sampleWorkspace();
    ws.hardLinks.pop();
    Object.assign(ws.softLinks[0]!, { fromId: "t1", toType: "task", toId: "t3" });
    expect(findProblems(ws)).toEqual([]);
  });

  it.each(CASES)("流-0 记录-3 数据对不上时能发现：%s", (_, breakIt, message) => {
    const ws = sampleWorkspace();
    breakIt(ws);
    expect(findProblems(ws).join("\n")).toContain(message);
  });

  it("格式定义会拒绝空标题、错误日期和过长的原因", () => {
    const ws = sampleWorkspace();
    ws.cards[0]!.title = "  ";
    ws.tasks[0]!.dueAt = "2027-02-30";
    ws.statusEvents[0]!.desc = "长".repeat(141);
    expect(workspaceSchema.safeParse(ws).error?.issues).toHaveLength(3);
  });
});
