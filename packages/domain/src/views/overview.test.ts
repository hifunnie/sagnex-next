import { describe, expect, it } from "vitest";
import { type Filter, NO_FILTER } from "../model/filter.ts";
import type { Scope, Workspace } from "../model/workspace.ts";
import { filterName, PRESETS, sameFilter } from "../rules/filters.ts";
import { sampleWorkspace } from "../testing.ts";
import { buildCardGraph } from "./card-graph.ts";
import { buildOverview, overviewOf, recentCards, type Sort } from "./overview.ts";

const TODAY = "2026-12-30";
const options = { today: TODAY, dueDays: 14 };

/** 在示例之外再加三张卡片：高优的 c2，低优、最近新建的 c3，没有任务的 c4。 */
function fourCards(): Workspace {
  const ws = sampleWorkspace();
  const [card, stream, task] = [ws.cards[0]!, ws.streams[0]!, ws.tasks[3]!];
  const add = (n: number, priority: "high" | "low" | null, day: string, due: string | null) => {
    const createdAt = `2026-12-${day}T01:00:00.000Z`;
    ws.cards.push({ ...card, id: `c${n}`, title: `卡片${n}`, createdAt });
    if (!priority) return;
    ws.streams.push({ ...stream, id: `x${n}`, cardId: `c${n}` });
    ws.tasks.push({ ...task, id: `y${n}`, streamId: `x${n}`, title: `任务${n}`, priority, dueAt: due });
  };
  add(2, "high", "01", "2027-01-10");
  add(3, "low", "20", "2026-12-28");
  add(4, null, "10", null);
  return ws;
}

const link = (ws: Workspace, id: string, from: [Scope, string], to: [Scope, string]) =>
  ws.softLinks.push({ ...ws.softLinks[0]!, id, fromType: from[0], fromId: from[1], toType: to[0], toId: to[1] });

describe("全部", () => {
  it("全部-5 四种排序，没有日期的排最后，一样时最近动过的在前", () => {
    const ws = fourCards();
    const order = (sort: Sort) => buildOverview(ws, NO_FILTER, sort, options).map(({ card }) => card.id).join(" ");
    expect(order("priority")).toBe("c2 c1 c3 c4");
    expect(order("active")).toBe("c3 c4 c1 c2");
    expect(order("due")).toBe("c3 c2 c4 c1");
    expect(order("created")).toBe("c3 c4 c1 c2");
  });

  it("全部-8 搜到的是里面的内容时写出来，另外算出逾期和临近的数量", () => {
    const ws = fourCards();
    link(ws, "l2", ["task", "t4"], ["card", "c2"]);
    const [first] = buildOverview(ws, { ...NO_FILTER, keyword: "第三页" }, "priority", options);
    expect(first).toMatchObject({ card: { id: "c1" }, streams: 2, links: 2, overdue: 0, hit: { kind: "note", target: { type: "task", id: "t2" } } });
    expect(buildOverview(ws, { ...NO_FILTER, keyword: "年终" }, "priority", options)[0]?.hit).toBeNull();
    ws.tasks.find((task) => task.id === "t2")!.dueAt = "2027-01-01";
    const rows = buildOverview(ws, NO_FILTER, "created", options);
    expect(rows.map(({ card, overdue, soon }) => [card.id, overdue, soon])).toEqual([["c3", 1, 0], ["c4", 0, 0], ["c1", 0, 1], ["c2", 0, 0]]);
  });

  it("全部-2 认得出现成的和保存过的条件，不管选的先后，也不看搜索的文字", () => {
    const mine: Filter = { ...NO_FILTER, statuses: ["todo", "paused"], keyword: "" };
    expect(PRESETS.map(({ name }) => name)).toEqual(["全部未完成", "正在进行", "已暂停", "快到期的", "全部卡片", "已归档"]);
    expect(filterName({ ...NO_FILTER, keyword: "搬家" }, [])).toBe("全部卡片");
    expect(filterName(mine, [])).toBeNull();
    expect(filterName({ ...mine, statuses: ["paused", "todo"] }, [{ name: "没在做的", filter: mine }])).toBe("没在做的");
    expect(sameFilter(mine, { ...mine, archived: true })).toBe(false);
  });

  it("顶-6 最近动过的卡片不含已归档的", () => {
    const ws = fourCards();
    ws.cards[2]!.archivedAt = "2026-12-29T00:00:00.000Z";
    expect(recentCards(ws, 2).map((card) => card.id)).toEqual(["c4", "c1"]);
  });
});

describe("关系图", () => {
  it("关系图-1 关系图-2 两张卡片之间合成一条线，不分方向；没有关联的单独列出", () => {
    const ws = fourCards();
    link(ws, "l2", ["task", "t4"], ["card", "c2"]);
    link(ws, "l3", ["task", "y2"], ["stream", "s1"]);
    link(ws, "l4", ["card", "c3"], ["card", "c2"]);
    const all = buildCardGraph(ws, ["c1", "c2", "c3", "c4"]);
    expect(all.edges.map(({ id, links }) => [id, links.length])).toEqual([["c1 c2", 2], ["c2 c3", 1]]);
    expect(all.edges[0]?.links.map(({ ends }) => ends.map(({ target }) => target.id))).toEqual([["t4", "c2"], ["s1", "y2"]]);
    expect([all.linked, all.around, all.alone]).toEqual([["c1", "c2", "c3"], [], ["c4"]]);
  });

  it("关系图-6 关联的另一张不符合筛选时也画，只画直接有关联的", () => {
    const ws = fourCards();
    link(ws, "l2", ["task", "t4"], ["card", "c2"]);
    link(ws, "l3", ["card", "c2"], ["card", "c3"]);
    const { edges, ...cards } = buildCardGraph(ws, ["c1", "c4"]);
    expect(edges.map(({ id }) => id)).toEqual(["c1 c2"]);
    expect(cards).toEqual({ linked: ["c1"], around: ["c2"], alone: ["c4"] });
    expect(overviewOf(ws, cards.around, TODAY).map(({ card, links }) => [card.id, links])).toEqual([["c2", 2]]);
  });

  it("关系图-1 卡片、任务流、任务任意搭配的关联都画，做完或归档了也画", () => {
    const ids = { card: ["c1", "c2"], stream: ["s1", "x2"], task: ["t4", "y2"] } as const;
    for (const one of ["card", "stream", "task"] as const) {
      for (const two of ["card", "stream", "task"] as const) {
        for (const archivedAt of [null, `${TODAY}T01:00:00.000Z`]) {
          const ws = fourCards();
          ws.softLinks = [];
          Object.assign(ws.cards.find(({ id }) => id === "c2")!, { archivedAt });
          link(ws, "l", [one, ids[one][0]], [two, ids[two][1]]);
          expect(buildCardGraph(ws, ["c1"]).edges.map(({ id }) => id), `${one} ${two} ${archivedAt}`).toEqual(["c1 c2"]);
        }
      }
    }
  });
});
