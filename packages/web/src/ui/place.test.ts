import { describe, expect, it } from "vitest";
import { place } from "./place";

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
