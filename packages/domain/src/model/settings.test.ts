import { describe, expect, it } from "vitest";
import { readDueDays } from "./settings.ts";

describe("聚焦-17 自己填的天数", () => {
  it("1 到 999 的整数都行，前后的空格和全角数字也认", () => {
    expect(["1", "45", "365", "999", " 30 ", "３０"].map(readDueDays)).toEqual([1, 45, 365, 999, 30, 30]);
  });

  it("别的都不行", () => {
    expect(["", " ", "0", "-3", "1.5", "1000", "1e2", "0x10", "十天"].map(readDueDays)).toEqual(Array(9).fill(null));
  });
});
