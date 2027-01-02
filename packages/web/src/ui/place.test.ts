import { describe, expect, it } from "vitest";
import { edgeFor, mostAt, place, placeAt, placeClear } from "./place";

const view = { width: 1000, height: 800 };
const panel = { width: 300, height: 200 };
const anchor = (left: number, top: number) => ({ left, top, width: 80, height: 32 });

describe("件-11 浮层位置", () => {
  it("默认在下方，左边对齐；也可以右边对齐或居中", () => {
    expect(place(anchor(400, 100), panel, view)).toEqual({ left: 400, top: 138 });
    expect(place(anchor(400, 100), panel, view, "end").left).toBe(180);
    expect(place(anchor(400, 100), panel, view, "center").left).toBe(290);
  });

  it("下方放不下时放到上方", () => {
    expect(place(anchor(100, 700), panel, view).top).toBe(494);
  });

  it("右侧放不下时放到左侧，再放不下就放到下方", () => {
    expect(place(anchor(100, 100), panel, view, "right")).toEqual({ left: 186, top: 100 });
    expect(place(anchor(800, 100), panel, view, "right")).toEqual({ left: 494, top: 100 });
    expect(place(anchor(100, 100), panel, { width: 390, height: 800 }, "right").top).toBe(138);
  });

  it("任何位置都不超出窗口", () => {
    for (let left = -40; left <= 1000; left += 40) {
      for (let top = -40; top <= 800; top += 40) {
        for (const side of ["start", "end", "center", "right"] as const) {
          const at = place(anchor(left, top), panel, view, side);
          expect(at.left >= 8 && at.left + panel.width <= 992 && at.top >= 8 && at.top + panel.height <= 792).toBe(true);
        }
      }
    }
  });
});

describe("关系图-3 停留时的卡片不挡住有关的卡片", () => {
  const box = (left: number, top: number) => ({ left, top, width: 200, height: 74 });
  it("默认在右边；右边有相关的卡片时换一边", () => {
    const from = box(400, 300);
    expect(placeClear(from, panel, view, [])).toEqual({ left: 606, top: 300 });
    expect(placeClear(from, panel, view, [box(700, 300)])).toEqual({ left: 94, top: 300 });
    expect(placeClear(from, panel, view, [box(700, 300), box(100, 300)])).toEqual({ left: 400, top: 380 });
  });

  it("靠近窗口边时仍在窗口里，也不盖住自己", () => {
    expect(placeClear(box(780, 700), panel, view, [])).toEqual({ left: 474, top: 592 });
  });
});

describe("聚焦-14 备注不挡住它的任务", () => {
  const block = (left: number, top: number) => ({ left, top, width: 230, height: 94 });
  it("按右、下、左、上的次序，选第一个放得下的", () => {
    expect(edgeFor(block(100, 300), panel, view)).toBe("right");
    expect(edgeFor(block(600, 300), panel, view)).toBe("below");
    expect(edgeFor(block(600, 600), panel, view)).toBe("left");
    expect(edgeFor(block(80, 600), panel, { width: 390, height: 800 })).toBe("above");
  });

  it("左右放时顶边对齐，上下放时右边对齐，都在窗口里", () => {
    expect(placeAt("right", block(100, 300), panel, view)).toEqual({ left: 336, top: 300 });
    expect(placeAt("left", block(600, 300), panel, view)).toEqual({ left: 294, top: 300 });
    expect(placeAt("below", block(600, 300), panel, view)).toEqual({ left: 530, top: 400 });
    expect(placeAt("above", block(600, 300), panel, view)).toEqual({ left: 530, top: 94 });
    expect(placeAt("right", block(100, 700), panel, view).top).toBe(592);
  });

  it("四边都放不下时，放在上下较空的一边，变矮后仍不挡住任务", () => {
    const small = { width: 390, height: 420 };
    for (const [top, edge] of [[100, "below"], [200, "above"]] as const) {
      const from = block(80, top);
      expect(edgeFor(from, { width: 300, height: 320 }, small)).toBe(edge);
      const size = { width: 300, height: mostAt(edge, from, small) };
      const at = placeAt(edge, from, size, small);
      expect(at.top + size.height <= from.top || at.top >= from.top + from.height).toBe(true);
    }
  });
});
