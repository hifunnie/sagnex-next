import { describe, expect, it } from "vitest";
import { layoutGraph } from "./graph-layout";
import { graphLine } from "./graph-line";
import { arrange, settle } from "./graph-settle";
import { packRows, type Point } from "./pack";

const CARD = { width: 100, height: 50 };
const sizes = { card: CARD, gap: { width: 20, height: 20 }, frame: { width: 900, height: 500 } };
const pairs = (text: string) => text.split(" ").map((pair) => ({ a: pair[0]!, b: pair[1]! }));
const layout = (ids: string, edges: string, frame = sizes.frame) => layoutGraph([...ids], pairs(edges), { ...sizes, frame });

const apart = (spots: Iterable<Point>) => {
  const all = [...spots];
  return all.every((a, i) => all.slice(i + 1).every((b) => Math.abs(a.x - b.x) >= CARD.width || Math.abs(a.y - b.y) >= CARD.height));
};

/** 线从第三张卡片下面穿过时返回 true。沿着线走一遍，看有没有落在卡片里。 */
function runsUnder(at: Map<string, Point>, a: string, b: string): boolean {
  const middle = ({ x, y }: Point) => ({ x: x + CARD.width / 2, y: y + CARD.height / 2 });
  const [from, to] = [middle(at.get(a)!), middle(at.get(b)!)];
  return Array.from({ length: 99 }, (_, step) => (step + 1) / 100).some((t) => {
    const spot = { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
    return [...at].some(([id, { x, y }]) => id !== a && id !== b && spot.x > x && spot.x < x + CARD.width && spot.y > y && spot.y < y + CARD.height);
  });
}

describe("关系图-5 卡片的位置", () => {
  it("不重叠，每次结果相同，放得下时都在外框里", () => {
    const first = layout("abcdefgh", "ab ac ad ae bf cg dh ef");
    expect(apart(first.values())).toBe(true);
    expect(layout("abcdefgh", "ab ac ad ae bf cg dh ef")).toEqual(first);
    for (const { x, y } of first.values()) expect(x >= 0 && y >= 0 && x + 100 <= 900 && y + 50 <= 500).toBe(true);
  });

  it("线不从别的卡片下面穿过", () => {
    for (const edges of ["ab bc", "ab bc cd de", "ab ac ad ae", "ab bc ca cd de", "ab ac ad be de"]) {
      const at = layout("abcde", edges);
      for (const { a, b } of pairs(edges)) expect(runsUnder(at, a, b), `${edges}：${a}${b}`).toBe(false);
    }
  });

  it("外框很窄、卡片很多时也不重叠", () => {
    const ids = Array.from({ length: 60 }, (_, index) => `n${index}`);
    const edges = ids.slice(1).map((id, index) => ({ a: ids[Math.floor(index / 3)]!, b: id }));
    for (const width of [320, 1600]) {
      const spots = layoutGraph(ids, edges, { ...sizes, frame: { width, height: 500 } });
      expect(spots.size).toBe(60);
      expect(apart(spots.values())).toBe(true);
    }
    expect(layoutGraph([], [], sizes).size).toBe(0);
  });

  it("拖到别的卡片上时，停在最近的空处；其他卡片不动", () => {
    const others = [{ x: 200, y: 200 }];
    expect(settle({ x: 0, y: 0 }, others, CARD, 900)).toEqual({ x: 0, y: 0 });
    expect(settle({ x: 210, y: 180 }, others, CARD, 900)).toEqual({ x: 210, y: 138 });
    expect(settle({ x: 5000, y: -50 }, others, CARD, 900)).toEqual({ x: 800, y: 0 });
    const all = layout("abcd", "ab bc cd");
    const target = all.get("b")!;
    const to = settle({ x: target.x + 5, y: target.y + 5 }, [...all].filter(([id]) => id !== "a").map(([, at]) => at), CARD, 900);
    const moved = arrange(all, new Map([["a", to]]), CARD, 900);
    expect(apart(moved.values())).toBe(true);
    expect([moved.get("a"), moved.get("b"), moved.get("d")]).toEqual([to, target, all.get("d")]);
  });

  it("窗口变窄后，拖过的卡片仍在里面，也不重叠", () => {
    const all = layout("abcd", "ab bc cd", { width: 400, height: 500 });
    const moved = arrange(all, new Map([["a", { x: 800, y: 10 }], ["b", { x: 780, y: 100 }]]), CARD, 400);
    expect(moved.get("a")!.x).toBe(300);
    expect(apart(moved.values())).toBe(true);
  });
});

describe("关系图-7 图有多高就占多高", () => {
  it("几组卡片一行放不下时换行，不超出左右；上面从头开始，左右居中", () => {
    for (const width of [500, 640, 900]) {
      const at = [...layout("abcdefghij", "ab bc cd ef gh ij", { width, height: 420 }).values()];
      expect(Math.max(...at.map(({ x }) => x)) + CARD.width, `${width}`).toBeLessThanOrEqual(width);
      expect(Math.min(...at.map(({ y }) => y))).toBe(12);
    }
    const [one, two] = [...layout("ab", "ab").values()].toSorted((a, b) => a.x - b.x);
    expect(one!.x).toBe(900 - two!.x - CARD.width);
  });
});

describe("关系图-2 线停在卡片边上", () => {
  it("横着、竖着、斜着都从边到边，中间写数字的地方在两头之间", () => {
    const from = { x: 200, y: 200 };
    for (const to of [{ x: 400, y: 200 }, { x: 200, y: 400 }, { x: 0, y: 90 }]) {
      const { ends, middle } = graphLine(from, to, CARD);
      for (const [index, card] of [from, to].entries()) {
        const [dx, dy] = [Math.abs(ends[index]!.x - card.x - 50) / 50, Math.abs(ends[index]!.y - card.y - 25) / 25];
        expect(Math.max(dx, dy)).toBeCloseTo(1);
      }
      expect(Math.hypot(middle.x - (ends[0].x + ends[1].x) / 2, middle.y - (ends[0].y + ends[1].y) / 2)).toBeLessThan(10);
    }
  });
});

it("大小不同的方块排成接近窗口形状的几行", () => {
  const boxes = Array.from({ length: 6 }, () => CARD);
  const wide = packRows(boxes, 3, 0);
  expect([wide.width, wide.height]).toEqual([300, 100]);
  expect(packRows(boxes, 0.5, 0).width).toBe(100);
  expect(packRows(boxes, 3, 0, 250).width).toBe(200);
  expect(packRows([], 1, 10)).toEqual({ points: [], width: 0, height: 0 });
});
