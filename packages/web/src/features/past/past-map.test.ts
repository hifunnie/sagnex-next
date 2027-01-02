import type { Workspace } from "@sagnex/domain";
import { sampleWorkspace } from "@sagnex/domain/testing";
import { describe, expect, it } from "vitest";
import { mapLinks } from "./past-map";

const T = "2026-12-30T01:00:00.000Z";
const KINDS = ["card", "stream", "task"] as const;
const IDS = { card: ["c1", "c2"], stream: ["s1", "x2"], task: ["t4", "y2"] } as const;

/** 示例之外再加一张卡片，和第一张之间只有一个关联。 */
function linked(one: (typeof KINDS)[number], two: (typeof KINDS)[number], to = 1): Workspace {
  const ws = sampleWorkspace();
  ws.cards.push({ ...ws.cards[0]!, id: "c2", title: "另一张" });
  ws.streams.push({ ...ws.streams[0]!, id: "x2", cardId: "c2" });
  ws.tasks.push({ ...ws.tasks[3]!, id: "y2", streamId: "x2" });
  ws.softLinks = [{ id: "l", createdAt: T, updatedAt: T, rev: 1, description: null, fromType: one, fromId: IDS[one][0], toType: two, toId: IDS[two][to]! }];
  return ws;
}

describe("过去-12 不同卡片之间的软关联都画", () => {
  for (const one of KINDS) {
    for (const two of KINDS) {
      it(`${one} 和 ${two}，做完或归档了也在；连着任务的才进到卡片里`, () => {
        const ws = linked(one, two);
        const ends = [["c1", one === "task" ? "t4" : null], ["c2", two === "task" ? "y2" : null]];
        const seen = () => mapLinks(ws).map((link) => link.ends.map(({ cardId, taskId }) => [cardId, taskId]));
        expect(seen()).toEqual([ends]);
        ws.cards.at(-1)!.archivedAt = T;
        ws.tasks.at(-1)!.status = "done";
        expect(seen()).toEqual([ends]);
      });
    }
  }

  it("同一张卡片里面的不画", () => expect(mapLinks(linked("card", "task", 0))).toEqual([]));
});
