import type { Workspace } from "./model/workspace.ts";

const T1 = "2026-12-01T01:00:00.000Z";
const T2 = "2026-12-02T01:00:00.000Z";
const T3 = "2026-12-03T01:00:00.000Z";
const made = { createdAt: T1, updatedAt: T1, rev: 1 };

/** 测试用的一小份完整数据：一张卡片，两条任务流，每种内容都有。 */
export function sampleWorkspace(): Workspace {
  const task = { ...made, description: null, dueAt: null, streamId: "s1", priority: "normal", completedAt: null } as const;
  const event = { batchId: null, desc: null, rev: 1 };
  return {
    cards: [{ ...made, id: "c1", title: "年终总结", description: null, archivedAt: null }],
    streams: [
      { ...made, id: "s1", cardId: "c1", title: "汇报材料", description: null, archivedAt: null },
      { ...made, id: "s2", cardId: "c1", title: null, description: null, archivedAt: null },
    ],
    tasks: [
      { ...task, id: "t1", title: "收集数据", status: "done", priority: "high", completedAt: T3 },
      { ...task, id: "t2", title: "制作幻灯片", status: "paused" },
      { ...task, id: "t3", title: "彩排", status: "todo", priority: "low" },
      { ...task, id: "t4", streamId: "s2", title: "列出目标", status: "todo" },
    ],
    statusEvents: [
      { ...event, id: "e1", taskId: "t1", seq: 1, fromStatus: "todo", toStatus: "in_progress", occurredAt: T2 },
      { ...event, id: "e2", taskId: "t1", seq: 2, fromStatus: "in_progress", toStatus: "done", occurredAt: T3 },
      { ...event, id: "e3", taskId: "t2", seq: 1, fromStatus: "todo", toStatus: "paused", desc: "等数据", occurredAt: T3 },
    ],
    hardLinks: [
      { fromTaskId: "t1", toTaskId: "t2", description: null, createdAt: T1 },
      { fromTaskId: "t2", toTaskId: "t3", description: null, createdAt: T1 },
    ],
    softLinks: [{ ...made, id: "l1", fromType: "task", fromId: "t4", toType: "stream", toId: "s1", description: "有关" }],
    notes: [
      { id: "n1", targetType: "task", targetId: "t2", content: "第三页待确认", createdAt: T2, updatedAt: null, rev: 1 },
    ],
    tags: [{ ...made, id: "g1", name: "工作", color: "indigo" }],
    cardTags: [{ cardId: "c1", tagId: "g1", createdAt: T1 }],
    savedFilters: [],
  };
}
