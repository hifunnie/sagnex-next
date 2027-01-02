import { describe, expect, it } from "vitest";
import { aboutSpots, belongPath, type Box, layoutFlow, pathOf } from "./flow-layout";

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

  it("没有前一步的都在第一列", () => {
    const { boxes, starts } = layout("abxc", "ab", "bc", "xc");
    expect(boxes.get("x")?.left).toBe(0);
    expect(starts).toHaveLength(2);
  });

  it("没有先后的从上到下按次序排；有先后的一组自己占一段，仍是一条直线", () => {
    const { boxes, starts, height } = layout("abcd", "cd");
    expect(["a", "b", "c", "d"].map((id) => boxes.get(id)?.top)).toEqual([0, 100, 200, 200]);
    expect([starts.length, height]).toEqual([3, 280]);
  });

  it("前面的总在左边，任务不重叠，线不穿过别的任务", () => {
    for (let seed = 1; seed <= 300; seed += 1) {
      const { boxes, routes, starts } = random(seed);
      expect(starts.every((box) => box.column.left === 0)).toBe(true);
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

describe("详情-26 说明的圆点", () => {
  const spots = (...links: string[]) => {
    const pairs = links.map((text) => ({ from: text[0]!, to: text[1]!, about: text[2] ? "说明" : null }));
    return aboutSpots(layoutFlow([..."abcd"].map((id) => ({ id, width: 200, height: 80 })), pairs, GAPS).routes).map(({ spot }) => spot);
  };

  it("只有写了说明的有，在线的正中间", () => {
    expect(spots("ab!", "bc")).toEqual([{ x: 225, y: 40 }]);
  });

  it("两条线在中间交叉时，圆点错开", () => {
    const all = spots("ac!", "ad!", "bc!", "bd!");
    const gaps = all.flatMap((a, index) => all.slice(index + 1).map((b) => Math.hypot(a.x - b.x, a.y - b.y)));
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(20);
  });
});

describe("详情-18 节点到第一列任务的线", () => {
  const starts = layout("abc").starts;

  it("两端是圆角，中间的直接接上；每个任务都连到", () => {
    expect(belongPath(starts, -27)).toBe("M0 40H-15Q-27 40 -27 52V228Q-27 240 -15 240H0M-27 140H0");
  });

  it("只有一个任务时是一条直线", () => {
    expect(belongPath(starts.slice(0, 1), -27)).toBe("M-27 40H0");
    expect(belongPath([], -27)).toBe("");
  });

  it("节点在上面时，从上面往下，只有最后一个是圆角", () => {
    expect(belongPath(starts, -27, -8)).toBe("M-27 -8V228Q-27 240 -15 240H0M-27 40H0M-27 140H0");
    expect(belongPath(starts.slice(0, 1), -27, -8)).toBe("M-27 -8V28Q-27 40 -15 40H0");
  });
});
