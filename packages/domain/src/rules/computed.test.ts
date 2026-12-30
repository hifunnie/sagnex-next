import { describe, expect, it } from "vitest";
import type { Priority, TaskStatus } from "../model/task.ts";
import type { Workspace } from "../model/workspace.ts";
import { sampleWorkspace } from "../testing.ts";
import { NO_FILTER } from "../model/filter.ts";
import { buildOverview } from "../views/overview.ts";
import { activityByCard, lastActiveAt } from "./activity.ts";
import { dueTasks, earliestDue } from "./due-tasks.ts";
import { summarize, summarizeWorkspace } from "./summary.ts";

const TODAY = "2026-12-30";
const ARCHIVED = "2026-12-20T00:00:00.000Z";
const task = (status: TaskStatus, priority: Priority = "normal") => ({ status, priority });
const statusOf = (...statuses: TaskStatus[]) => summarize(statuses.map((status) => task(status))).status;
const withDue = (dates: Record<string, string>, ws: Workspace = sampleWorkspace()) => {
  for (const row of ws.tasks) row.dueAt = dates[row.id] ?? null;
  return ws;
};

describe("算出来的内容", () => {
  it("算-1 任务流的状态按进行中、已暂停、待开始、已完成的顺序看", () => {
    expect(statusOf("done", "todo", "paused", "in_progress")).toBe("in_progress");
    expect(statusOf("done", "todo", "paused")).toBe("paused");
    expect(statusOf("done", "todo")).toBe("todo");
    expect(statusOf("done", "done")).toBe("done");
    expect(statusOf()).toBe("empty");
  });

  it("总-1 算-2 卡片的状态由任务算出来，不算已归档的任务流", () => {
    const ws = sampleWorkspace();
    expect(summarizeWorkspace(ws).cards.get("c1")?.status).toBe("paused");
    ws.streams[0]!.archivedAt = ARCHIVED;
    const { cards, streams } = summarizeWorkspace(ws);
    expect(cards.get("c1")).toEqual({ status: "todo", priority: "normal", done: 0, total: 1 });
    expect(streams.get("s1")).toMatchObject({ status: "paused", total: 3 });
  });

  it("算-3 进度是已完成几个、一共几个", () => {
    expect(summarizeWorkspace(sampleWorkspace()).cards.get("c1")).toMatchObject({ done: 1, total: 4 });
    expect(summarize([])).toMatchObject({ done: 0, total: 0 });
  });

  it("算-4 优先级取没做完的任务里最高的，没有时不显示", () => {
    expect(summarize([task("done", "high"), task("todo", "low"), task("paused")]).priority).toBe("normal");
    expect(summarize([task("done", "high")]).priority).toBeNull();
    expect(summarize([]).priority).toBeNull();
  });

  it("算-5 逾期和临近的才提醒，不含已完成和已归档的", () => {
    const ws = withDue({ t1: "2026-12-01", t2: "2026-12-29", t3: "2027-01-01", t4: "2027-01-02" });
    const found = (days: number) => dueTasks(ws, TODAY, days).map(({ task: row, state }) => `${row.id} ${state}`);
    expect(found(7)).toEqual(["t2 overdue", "t3 soon", "t4 later"]);
    expect(found(2)).toEqual(["t2 overdue", "t3 soon"]);
    ws.streams[0]!.archivedAt = ARCHIVED;
    expect(found(7)).toEqual(["t4 later"]);
    ws.cards[0]!.archivedAt = ARCHIVED;
    expect(found(7)).toEqual([]);
  });

  it("算-6 查找卡片时看没做完的任务里最早的日期，没有日期的排最后", () => {
    const ws = withDue({ t1: "2026-12-01", t2: "2027-01-08", t3: "2027-01-03" });
    expect(earliestDue(ws)).toEqual(new Map([["c1", "2027-01-03"]]));
    ws.cards.unshift({ ...ws.cards[0]!, id: "没有日期" });
    expect(buildOverview(ws, NO_FILTER, "due", { today: TODAY, dueDays: 14 }).map(({ card }) => card.id)).toEqual(["c1", "没有日期"]);
    ws.streams[0]!.archivedAt = ARCHIVED;
    expect(earliestDue(ws).size).toBe(0);
  });

  it("最近动过是最近一次改状态或写备注，没有时是创建时间", () => {
    const ws = sampleWorkspace();
    const [card] = ws.cards;
    expect(lastActiveAt(card!, activityByCard(ws).get("c1"))).toBe("2026-12-03T01:00:00.000Z");
    expect(lastActiveAt(card!)).toBe(card!.createdAt);
  });
});
