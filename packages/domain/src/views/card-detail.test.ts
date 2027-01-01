import { describe, expect, it } from "vitest";
import type { TaskStatus } from "../model/task.ts";
import type { Workspace } from "../model/workspace.ts";
import { hasLoop } from "../rules/order.ts";
import { sampleWorkspace } from "../testing.ts";
import { buildCardDetail, foldDone } from "./card-detail.ts";
import { cardLinksOf, connectionsFrom, joinableStreams, linkableTasks, relatable } from "./choices.ts";

const ids = (rows: readonly { id: string }[]) => rows.map((row) => row.id);

/** 用“甲乙 乙丙”写先后，大写的是已完成。 */
function flow(text: string) {
  const base = sampleWorkspace();
  const pairs = text.split(" ");
  const names = [...new Set(pairs.join(""))];
  const status = (name: string): TaskStatus => (name === name.toUpperCase() ? "done" : "todo");
  return {
    tasks: names.map((id) => ({ ...base.tasks[0]!, id, status: status(id) })),
    links: pairs.map((pair) => ({ fromTaskId: pair[0]!, toTaskId: pair[1]!, description: null, createdAt: "" })),
  };
}
const folded = (text: string) => {
  const { folds, links } = foldDone(flow(text));
  return { folds: folds.map(({ id, count }) => `${id.slice(5)}${count}`), links: links.map(({ from, to }) => `${from}>${to}`.replaceAll("fold ", "")) };
};

describe("卡片详情", () => {
  it("详情-8 详情-14 全部完成的和已归档的单独分开，进度不算已归档的（算-2）", () => {
    const ws = sampleWorkspace();
    ws.tasks[3]!.status = "done";
    let detail = buildCardDetail(ws, "c1")!;
    expect([detail.streams, detail.finished, detail.archived].map((rows) => rows.map(({ stream }) => stream.id))).toEqual([["s1"], ["s2"], []]);
    expect(detail.summary).toMatchObject({ done: 2, total: 4 });
    expect(ids(detail.streams[0]!.tasks)).toEqual(["t1", "t2", "t3"]);
    ws.streams[1]!.archivedAt = "2026-12-09T00:00:00.000Z";
    detail = buildCardDetail(ws, "c1")!;
    expect(detail.archived.map(({ stream }) => stream.id)).toEqual(["s2"]);
    expect(detail.summary).toMatchObject({ done: 1, total: 3 });
    expect(buildCardDetail(ws, "没有")).toBeNull();
  });

  it("详情-7 连在一起的已完成任务合成一个，中间的也收，先后还在", () => {
    expect(folded("AB Bc cD DE Ef")).toEqual({ folds: ["A2", "D2"], links: ["A>c", "c>D", "D>f"] });
    expect(folded("AB AC Bd Cd")).toEqual({ folds: ["A3"], links: ["A>d"] });
  });

  it("详情-7 中间隔着没做完的任务时不合并，不会绕成一圈", () => {
    const { folds, links } = folded("Ab bC AC");
    expect(folds).toEqual(["A1", "C1"]);
    expect(links).toEqual(["A>b", "b>C", "A>C"]);
    const wide = foldDone(flow("AB Bc cD AD DE Ae"));
    expect(hasLoop(wide.links.map(({ from, to }) => ({ fromTaskId: from, toTaskId: to })))).toBe(false);
  });

  it("详情-7 没有先后的已完成任务合成一个，和别的没有连线", () => {
    const { tasks, links } = flow("Ab");
    const lone = ["X", "Y"].map((id) => ({ ...tasks[0]!, id }));
    const { folds, links: left } = foldDone({ tasks: [...tasks, ...lone], links });
    expect(folds).toEqual([{ id: "fold A", count: 1 }, { id: "fold X", count: 2 }]);
    expect(left).toHaveLength(1);
  });

  it("详情-11 只列出能连的任务", () => {
    const ws = sampleWorkspace();
    expect(ids(linkableTasks(ws, "t1", "after"))).toEqual(["t3", "t4"]);
    expect(ids(linkableTasks(ws, "t1", "before"))).toEqual(["t4"]);
    expect(ids(joinableStreams(ws, { type: "task", id: "t1" }))).toEqual(["s2"]);
    ws.streams[1]!.archivedAt = "2026-12-09T00:00:00.000Z";
    expect(ids(linkableTasks(ws, "t1", "before"))).toEqual([]);
  });

  it("详情-15 拖线时只在同一张卡片里找，已归档的不能连", () => {
    const ws = sampleWorkspace();
    ws.cards.push({ ...ws.cards[0]!, id: "c2" });
    ws.streams.push({ ...ws.streams[0]!, id: "s9", cardId: "c2" });
    const found = (type: "task" | "stream", id: string) => connectionsFrom(ws, { type, id }).map(({ target, kinds }) => `${target.id} ${kinds[0]}`);
    expect(found("task", "t1")).toEqual(["s2 attach", "t3 order", "t4 order"]);
    expect(found("stream", "s2")).toEqual(["s1 merge", "t1 take", "t2 take", "t3 take"]);
    ws.streams[0]!.archivedAt = "2026-12-09T00:00:00.000Z";
    expect(found("stream", "s2")).toEqual([]);
  });

  it("关联-2 只列出能关联的；抽屉-8 卡片的关联包括里面的，并知道来自哪一个", () => {
    const ws: Workspace = sampleWorkspace();
    const names = (type: "task" | "card", id: string) => relatable(ws, { type, id }).map(({ target }) => target.id);
    expect(names("task", "t1")).toEqual(["c1", "s2", "t4"]);
    expect(names("task", "t4")).toEqual(["c1", "t1", "t2", "t3"]);
    ws.softLinks.push({ ...ws.softLinks[0]!, id: "l2", fromType: "task", fromId: "t1", toType: "card", toId: "c1", createdAt: "2026-12-09T00:00:00.000Z" });
    expect(cardLinksOf(ws, "c1").map(({ link, target, own }) => [link.id, target.id, own?.task?.id ?? null])).toEqual([
      ["l2", "t1", null],
      ["l1", "s1", "t4"],
    ]);
  });

});
