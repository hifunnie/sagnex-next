import { describe, expect, it } from "vitest";
import { monthDays, quickDays, shiftMonth } from "./calendar";

describe("日历", () => {
  it("从周一开始显示六周", () => {
    const days = monthDays("2027-01-15");
    expect(days).toHaveLength(42);
    expect(days[0]).toBe("2026-12-28");
    expect(days[4]).toBe("2027-01-01");
    expect(monthDays("2027-02-01")[0]).toBe("2027-02-01");
  });

  it("换月会跨年", () => {
    expect(shiftMonth("2026-12-31", 1)).toBe("2027-01-01");
    expect(shiftMonth("2027-01-31", -1)).toBe("2026-12-01");
  });

  it("件-7 常用日期：今天、明天、一周后", () => {
    expect(quickDays("2026-12-30").map(({ day }) => day)).toEqual(["2026-12-30", "2026-12-31", "2027-01-06"]);
  });
});
