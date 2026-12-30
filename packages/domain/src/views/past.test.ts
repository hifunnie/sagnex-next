import { describe, expect, it } from "vitest";
import { sampleWorkspace } from "../testing.ts";
import { captionAt, pastMarks, pastNews } from "./past-news.ts";
import { pastScene, pastTimes, rangeStart, tallyOf, taskUntil } from "./past.ts";

const at = (day: number, hour = 4) => `2026-12-${String(day).padStart(2, "0")}T${String(hour).padStart(2, "0")}:00:00.000Z`;

describe("过去", () => {
  it("过去-4 看到某一刻时，只有那时已经发生的事", () => {
    const ws = sampleWorkspace();
    ws.notes[0]!.updatedAt = at(9);
    ws.softLinks[0]!.createdAt = at(3);
    ws.cards[0]!.archivedAt = at(5);
    const seen = (time: string) => {
      const scene = pastScene(ws, time);
      return [[...scene.status.values()], [...scene.noted], scene.links.size, scene.archived.size];
    };
    expect(seen("2026-11-30T00:00:00.000Z")).toEqual([[null, null, null, null], [], 0, 0]);
    expect(seen(at(1))).toEqual([["todo", "todo", "todo", "todo"], [], 0, 0]);
    expect(seen(at(2))).toEqual([["in_progress", "todo", "todo", "todo"], ["t2"], 0, 0]);
    expect(seen(at(3))).toEqual([["done", "paused", "todo", "todo"], [], 1, 0]);
    expect(seen(at(6))).toEqual([["done", "paused", "todo", "todo"], [], 1, 1]);
  });

  it("过去-10 一个任务截至当时的状态变化和备注；后来才改的不写已修改", () => {
    const ws = sampleWorkspace();
    ws.notes[0]!.updatedAt = at(9);
    expect(taskUntil(ws, "t2", at(1))).toEqual({ events: [], notes: [] });
    expect(taskUntil(ws, "t2", at(2)).notes.map((note) => note.updatedAt)).toEqual([null]);
    expect(taskUntil(ws, "t2", at(10))).toMatchObject({ events: [{ desc: "等数据" }], notes: [{ updatedAt: at(9) }] });
    expect(taskUntil(ws, "t1", at(10)).events.map((event) => event.toStatus)).toEqual(["done", "in_progress"]);
  });

  it("过去-6 只数当时已经有的任务，可以只数一部分", () => {
    const ws = sampleWorkspace();
    ws.tasks[3]!.createdAt = at(8);
    const scene = pastScene(ws, at(5));
    expect(tallyOf(scene, scene.status.keys())).toEqual({ todo: 1, in_progress: 0, paused: 1, done: 1, total: 3 });
    expect(tallyOf(scene, ["t1", "t4"])).toEqual({ todo: 0, in_progress: 0, paused: 0, done: 1, total: 1 });
  });

  it("过去-8 字幕先说完成，再说开始或暂停，最后是备注；还没发生的不算", () => {
    const ws = sampleWorkspace();
    ws.statusEvents[2]!.occurredAt = at(3, 3);
    ws.notes.push({ ...ws.notes[0]!, id: "n2", createdAt: at(4, 2) });
    const news = pastNews(ws);
    const said = (time: string) => {
      const caption = captionAt(news, time);
      return caption && [caption.main.place.task?.id, caption.main.status, caption.count];
    };
    expect(said(at(1))).toBeNull();
    expect(said(at(2))).toEqual(["t1", "in_progress", 2]);
    expect(said(at(3))).toEqual(["t1", "done", 2]);
    expect(said(at(3, 2))).toEqual(["t1", "done", 1]);
    expect(said(at(4))).toEqual(["t2", null, 1]);
  });

  it("过去-7 时间条下的小点：完成或暂停，同一天都有时算完成", () => {
    const ws = sampleWorkspace();
    expect([...pastMarks(pastNews(ws), "2026-12-01")]).toEqual([["2026-12-03", "done"]]);
    ws.statusEvents[2]!.occurredAt = at(5);
    expect([...pastMarks(pastNews(ws), "2026-12-04")]).toEqual([["2026-12-05", "paused"]]);
  });

  it("补-3 本月、近三个月、今年、全部，第一条记录之前的空白不放", () => {
    const early = "2025-03-08";
    expect(rangeStart("month", "2026-12-30", early)).toBe("2026-12-01");
    expect(rangeStart("quarter", "2026-12-30", early)).toBe("2026-09-30");
    expect(rangeStart("quarter", "2026-05-31", early)).toBe("2026-02-28");
    expect(rangeStart("quarter", "2026-02-10", early)).toBe("2025-11-10");
    expect(rangeStart("year", "2026-12-30", early)).toBe("2026-01-01");
    expect(rangeStart("all", "2026-12-30", early)).toBe(early);
    expect(rangeStart("quarter", "2026-12-30", "2026-12-05")).toBe("2026-12-05");
    expect(rangeStart("all", "2026-12-30", "2027-01-01")).toBe("2026-12-30");
  });

  it("画面变化的时刻从早到晚，不重复", () => {
    const ws = sampleWorkspace();
    ws.cards[0]!.archivedAt = at(9);
    expect(pastTimes(ws)).toEqual(["2026-12-01T01:00:00.000Z", "2026-12-02T01:00:00.000Z", "2026-12-03T01:00:00.000Z", at(9)]);
  });
});
