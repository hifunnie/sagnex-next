import { describe, expect, it } from "vitest";
import { apart, createPace } from "./pace";

const DAY = 86_400_000;

describe("过去-5 自动快慢", () => {
  it("同一时刻的几件错开，先后不变", () => {
    expect(apart([5, 5, 5, 6, 20])).toEqual([5, 6, 7, 8, 20]);
  });

  it("每件事至少留 1 秒，很长的空白最多 1.6 秒", () => {
    const moments = [DAY, DAY + 1, DAY * 2, DAY * 40];
    const pace = createPace(moments, 0, DAY * 41);
    const seconds = moments.map(pace.secondsAt);
    expect(seconds[0]).toBeCloseTo(1 / 2.2);
    [1, 1, 1.6].forEach((hold, index) => expect(seconds[index + 1]! - seconds[index]!).toBeCloseTo(hold));
    expect(pace.total - seconds[3]!).toBeCloseTo(1);
  });

  it("没有事时每秒约走 2.2 天，两边可以来回换算", () => {
    const pace = createPace([], 0, DAY * 2.2);
    expect(pace.total).toBeCloseTo(1);
    expect(pace.timeAt(0.5)).toBeCloseTo(DAY * 1.1);
    const busy = createPace([DAY, DAY * 3], 0, DAY * 9);
    for (const time of [0, DAY / 2, DAY, DAY * 2, DAY * 3, DAY * 8]) expect(busy.timeAt(busy.secondsAt(time))).toBeCloseTo(time, 0);
    expect([busy.timeAt(0), busy.timeAt(busy.total), busy.timeAt(99)]).toEqual([0, DAY * 9, DAY * 9]);
  });
});
