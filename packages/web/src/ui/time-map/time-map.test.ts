import type { PastStatus } from "@sagnex/domain";
import { describe, expect, it } from "vitest";
import { fitTo, glide, toScreen, zoomAt } from "./camera";
import { boundsOf, layoutTime, type MapCard } from "./layout";
import { isSeen, looksOf, moveLinks, type LinkMotion, routeLinks } from "./link-lines";
import { createMotion, jumpTo, type MotionGoal, moveOn } from "./motion";

const link = (pair: string) => ({ from: pair[0] ?? "", to: pair[1] ?? "" });
const card = (id: string, ...lanes: [ids: string, links: string][]): MapCard => ({
  id,
  title: id,
  lanes: lanes.map(([ids, links]) => ({ ids: [...ids], links: links ? links.split(" ").map(link) : [] })),
});
const CARDS = [card("一", ["abcd", "ab bc cd ad"], ["e", ""]), card("二", ["fghi", "fg fh fi"]), card("三", ["j", ""]), card("四", ["kl", "kl"], ["mn", "mn"])];

describe("过去：位置", () => {
  it("过去-1 每张卡片一块底，互不重叠，任务都在自己的底里", () => {
    for (const aspect of [0.5, 1.6, 2.4]) {
      const layout = layoutTime(CARDS, aspect);
      expect(layout.nodes.size).toBe(14);
      for (const node of layout.nodes.values()) {
        const { left, right, top, bottom } = layout.plots.find((plot) => plot.id === node.cardId)!.bounds;
        expect(node.x > left && node.x < right && node.y > top && node.y < bottom).toBe(true);
      }
      for (const [index, { bounds: a, edge }] of layout.plots.entries()) {
        expect(edge.every(({ x, y }) => x >= a.left && x <= a.right && y >= a.top && y <= a.bottom)).toBe(true);
        for (const { bounds: b } of layout.plots.slice(index + 1)) {
          expect(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top).toBe(true);
        }
      }
    }
  });

  it("过去-1 前面的任务在左边，线不会穿过别的任务", () => {
    const { nodes, wires } = layoutTime(CARDS, 1.6);
    for (const { from, to, points } of wires) {
      expect(nodes.get(from)!.x).toBeLessThan(nodes.get(to)!.x);
      expect(points[0]).toMatchObject({ x: nodes.get(from)!.x, y: nodes.get(from)!.y });
      expect(points.at(-1)!.x).toBeCloseTo(nodes.get(to)!.x);
      const others = [...nodes.values()].filter((node) => node.id !== from && node.id !== to);
      for (const node of others) expect(Math.min(...points.map(({ x, y }) => Math.hypot(x - node.x, y - node.y)))).toBeGreaterThan(12);
    }
  });

  it("过去-2 同样的卡片每次放在同样的位置", () => {
    expect(layoutTime(CARDS, 1.6)).toEqual(layoutTime(CARDS, 1.6));
    expect(layoutTime([], 1.6).plots).toEqual([]);
  });

  it("过去-9 缩放时鼠标下面的东西不动；看全部时放得下；移动会停在终点", () => {
    const layout = layoutTime(CARDS, 1.6);
    const size = { width: 1280, height: 844 };
    const camera = fitTo(boundsOf(layout, null), size);
    const { left, top, right, bottom } = boundsOf(layout, null);
    expect(toScreen(camera, { x: left, y: top }).x).toBeGreaterThanOrEqual(23.9);
    expect(toScreen(camera, { x: right, y: bottom }).y).toBeLessThanOrEqual(844 - 195.9);
    const phone = fitTo(boundsOf(layout, null), { width: 375, height: 400 });
    expect(phone.zoom).toBeGreaterThan(0.6);
    expect(toScreen(phone, { x: left, y: top }).y).toBeCloseTo(108);
    const point = { x: 300, y: 200 };
    const near = zoomAt(camera, toScreen(camera, point), 1.5);
    expect(toScreen(near, point).x).toBeCloseTo(toScreen(camera, point).x);
    expect(zoomAt(camera, point, 100).zoom).toBe(2.4);
    let moving = near;
    for (let frame = 0; frame < 200; frame += 1) moving = glide(moving, camera, 1 / 60);
    expect(moving).toBe(camera);
  });
});

describe("过去：软关联", () => {
  const layout = layoutTime(CARDS, 1.6);
  const end = (cardId: string, taskId: string | null = null) => ({ cardId, taskId, name: cardId });
  const links = [
    { id: "cc", text: null, ends: [end("一"), end("二")] as const },
    { id: "cc2", text: null, ends: [end("二"), end("一")] as const },
    { id: "ct", text: "说明", ends: [end("三"), end("四", "k")] as const },
  ];
  const lines = routeLinks(layout, links);
  const always = () => true;

  it("过去-12 连着卡片的停在边缘，连着任务的停在任务上；两条线不重合", () => {
    const awayFrom = (cardId: string, { x, y }: { x: number; y: number }) => Math.min(...layout.plots.find((plot) => plot.id === cardId)!.edge.map((point) => Math.hypot(point.x - x, point.y - y)));
    const [one, two, task] = lines.map((line) => line.points);
    expect(awayFrom("一", one!.at(0)!)).toBeLessThan(25);
    expect(awayFrom("二", one!.at(-1)!)).toBeLessThan(25);
    expect(awayFrom("三", task!.at(0)!)).toBeLessThan(25);
    expect(task!.at(-1)!.x).toBeCloseTo(layout.nodes.get("k")!.x);
    expect(Math.hypot(one!.at(0)!.x - two!.at(-1)!.x, one!.at(0)!.y - two!.at(-1)!.y)).toBeGreaterThan(8);
  });

  it("过去-13 指向线、卡片、任务时，有关的变清楚，其他变淡；没有有关的就不变", () => {
    const looks = (type: "task" | "card" | "link", id: string) => [...looksOf(lines, { type, id }, always).values()];
    expect(looks("link", "ct")).toEqual([-1, -1, 1]);
    expect(looks("card", "一")).toEqual([1, 1, -1]);
    expect(looks("task", "k")).toEqual([-1, -1, 1]);
    expect(looks("task", "a")).toEqual([0, 0, 0]);
    expect([...looksOf(lines, null, always).values()]).toEqual([0, 0, 0]);
  });

  it("过去-14 平时不显示的线，指向它或它的卡片时才显示，也才指得着", () => {
    const look = (focus: Parameters<typeof looksOf>[1]) => {
      const motion = new Map<string, LinkMotion>();
      moveLinks(motion, looksOf(lines, focus, ({ id }) => id !== "ct"), null);
      return ["cc", "ct"].map((id) => isSeen(motion.get(id)!));
    };
    expect(look(null)).toEqual([true, false]);
    expect(look({ type: "card", id: "四" })).toEqual([true, true]);
    expect(look({ type: "card", id: "一" })).toEqual([true, false]);
  });

  it("动-9 新建立的约 0.8 秒连起来；直接跳过去时已经连好；当时没有的不画", () => {
    const motion = new Map<string, LinkMotion>();
    const all = looksOf(lines, null, always);
    moveLinks(motion, all, 0.4);
    expect(motion.get("cc")!.grown).toBeCloseTo(0.5);
    expect(moveLinks(motion, all, 0.5)).toBe(true);
    expect(motion.get("cc")!.grown).toBe(1);
    expect(moveLinks(motion, all, 0.1)).toBe(false);
    moveLinks(motion, new Map(), 0.1);
    expect(motion.size).toBe(0);
    moveLinks(motion, all, null);
    expect(motion.get("cc")).toEqual({ grown: 1, look: 0 });
  });
});

describe("过去：动画", () => {
  const wires = [{ from: "a", to: "b", points: [] }];
  const goal = (a: PastStatus, b: PastStatus, speed = 1): MotionGoal => ({
    status: new Map([["a", a], ["b", b]]),
    shownOf: () => 1,
    named: new Set([...(a === "in_progress" ? ["a"] : []), ...(b === "in_progress" ? ["b"] : [])]),
    wires,
    mark: null,
    speed,
    breathing: false,
  });
  const start = (from: MotionGoal) => {
    const motion = createMotion();
    jumpTo(motion, from);
    return motion;
  };
  const run = (motion: ReturnType<typeof start>, to: MotionGoal, seconds: number, each?: () => void) => {
    let moving = true;
    for (let frame = 0; frame < seconds * 60; frame += 1) {
      moving = moveOn(motion, to, 1 / 60);
      each?.();
    }
    return moving;
  };

  it("动-1 开始做时弹开，稍微过头再停住，绿光亮起", () => {
    const motion = start(goal("todo", "todo"));
    const node = motion.nodes.get("a")!;
    let widest = 0;
    expect(run(motion, goal("in_progress", "todo"), 3, () => (widest = Math.max(widest, node.open)))).toBe(false);
    expect(widest).toBeGreaterThan(1.02);
    expect(widest).toBeLessThan(1.3);
    expect(node.open).toBeCloseTo(1);
    expect(node.glow).toBeCloseTo(1);
  });

  it("动-3 做完时收回成绿点，波纹放完就没有了", () => {
    const motion = start(goal("in_progress", "todo"));
    const node = motion.nodes.get("a")!;
    run(motion, goal("done", "todo"), 0.3);
    expect(node.sinceDone).toBeGreaterThan(0.2);
    expect(run(motion, goal("done", "todo"), 2)).toBe(false);
    expect(node).toMatchObject({ status: "done", sinceDone: null });
    expect(node.open).toBeCloseTo(0);
    expect(node.glow).toBeCloseTo(0);
    expect(node.done).toBeCloseTo(1);
  });

  it("动-4 墨色约 0.65 秒流到下一步，到达时弹一下；快放时更快", () => {
    const motion = start(goal("in_progress", "todo"));
    const next = motion.nodes.get("b")!;
    run(motion, goal("done", "todo"), 0.6);
    expect(motion.ink[0]).toBeGreaterThan(0.85);
    expect(motion.ink[0]).toBeLessThan(1);
    expect(next.size).toBe(1);
    run(motion, goal("done", "todo"), 0.12);
    expect(motion.ink[0]).toBe(1);
    expect(next.size).toBeGreaterThan(1.05);
    const fast = start(goal("in_progress", "todo", 2));
    run(fast, goal("done", "todo", 2), 0.35);
    expect(fast.ink[0]).toBe(1);
  });

  it("动-5 暂停时光收回，变成琥珀色后不再动", () => {
    const motion = start(goal("in_progress", "todo"));
    expect(run(motion, goal("paused", "todo"), 3)).toBe(false);
    const { open, glow, paused } = motion.nodes.get("a")!;
    expect(open).toBeCloseTo(0);
    expect(glow).toBeCloseTo(0);
    expect(paused).toBeCloseTo(1);
  });

  it("动-8 字幕说到的任务亮起一圈，说到下一件时散开；同一个任务再说到时重新亮", () => {
    const motion = start(goal("todo", "todo"));
    const [a, b] = [motion.nodes.get("a")!, motion.nodes.get("b")!];
    const say = (id: string, key: string) => ({ ...goal("todo", "todo"), mark: { id, key } });
    run(motion, say("a", "1"), 2);
    expect(a.marked).toBeCloseTo(1);
    run(motion, say("a", "2"), 1 / 60);
    expect(a.marked).toBeLessThan(0.2);
    expect(run(motion, say("b", "3"), 2)).toBe(false);
    expect([a.marked, b.marked]).toEqual([expect.closeTo(0), expect.closeTo(1)]);
    jumpTo(motion, say("a", "1"));
    expect(motion.nodes.get("a")!.marked).toBe(1);
  });

  it("动-7 往回拖时直接变成当时的样子，不放波纹", () => {
    const motion = start(goal("in_progress", "todo"));
    jumpTo(motion, goal("done", "in_progress"));
    expect(motion.nodes.get("a")).toMatchObject({ open: 0, done: 1, sinceDone: null });
    expect(motion.nodes.get("b")).toMatchObject({ open: 1, glow: 1, size: 1 });
    expect(motion.ink).toEqual([1]);
    expect(moveOn(motion, goal("done", "in_progress"), 1 / 60)).toBe(false);
  });
});
