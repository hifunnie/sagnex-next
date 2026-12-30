import { describe, expect, it } from "vitest";
import { type Box, layoutFlow, pathOf } from "./flow-layout";

const GAPS = { x: 50, y: 20 };
const layout = (ids: string, ...pairs: string[]) =>
  layoutFlow([...ids].map((id) => ({ id, width: id < "a" ? 60 : 200, height: id < "a" ? 30 : 80 })), pairs.map((pair) => ({ from: pair[0]!, to: pair[1]! })), GAPS);
const apart = (a: Box, b: Box) =>
  a.left + a.width <= b.left || b.left + b.width <= a.left || a.top + a.height <= b.top || b.top + b.height <= a.top;

/** 随便生成一张没有绕圈的图，每次一样。 */
function random(seed: number) {
  let state = seed;
  const next = (max: number) => (state = (state * 48271) % 2147483647) % max;
  const ids = "abcdefghijABC".slice(0, 5 + next(9));
  const pairs = Array.from({ length: next(16) }, () => [next(ids.length), next(ids.length)].toSorted((a, b) => a - b));
  const links = new Set(pairs.filter(([a, b]) => a !== b).map(([a, b]) => ids[a!]! + ids[b!]!));
  return layout(ids, ...links);
}

describe("详情-3 任务的位置和连线", () => {
  it("一条直线排在同一行，分支上下排开、居中", () => {
    const line = layout("abc", "ab", "bc");
    expect(["a", "b", "c"].map((id) => line.boxes.get(id)?.left)).toEqual([0, 250, 500]);
    expect([line.width, line.height]).toEqual([700, 80]);
    const fork = layout("abcd", "ab", "ac", "bd", "cd").boxes;
    expect(["a", "b", "c", "d"].map((id) => fork.get(id)?.top)).toEqual([50, 0, 100, 50]);
  });

  it("后来加的前一步紧挨着它的后一步", () => {
    const { boxes } = layout("abxc", "ab", "bc", "xc");
    expect(boxes.get("x")?.left).toBe(boxes.get("b")?.left);
  });

  it("前面的总在左边，任务不重叠，线不穿过别的任务", () => {
    for (let seed = 1; seed <= 300; seed += 1) {
      const { boxes, routes } = random(seed);
      const all = [...boxes];
      for (const [id, box] of all) for (const [other, that] of all) expect(id === other || apart(box, that), `${seed}`).toBe(true);
      for (const { link, boxes: route } of routes) {
        expect(route.every((box, index) => index === 0 || route[index - 1]!.column.right < box.column.left)).toBe(true);
        // 线只在经过的那一格里走直线，这一格不能碰到别的任务。
        for (const box of route) {
          const lane = { ...box, left: box.column.left, width: box.column.right - box.column.left };
          for (const [id, that] of all) expect(id === link.from || id === link.to || apart(lane, that), `${seed}`).toBe(true);
        }
      }
    }
  });

  it("线从右边出、左边进", () => {
    const { routes } = layout("Ab", "Ab");
    expect(pathOf(routes[0]!.boxes)).toBe("M60 40H60C85 40 85 40 110 40H110");
  });
});
