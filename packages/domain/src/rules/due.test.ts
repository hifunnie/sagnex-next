import { describe, expect, it } from "vitest";
import { daysBetween, dueState, localDay } from "./due.ts";

describe("截止日期", () => {
  it("跨年也能算对天数", () => {
    expect(daysBetween("2026-12-30", "2027-01-06")).toBe(7);
    expect(daysBetween("2026-12-30", "2026-12-28")).toBe(-2);
  });

  it("按这台电脑的时区算是哪一天", () => {
    expect(localDay(new Date(2027, 0, 6, 0, 1))).toBe("2027-01-06");
    expect(localDay(new Date(2026, 11, 30, 23, 59))).toBe("2026-12-30");
  });

  it("算-5 区分逾期、临近和以后", () => {
    expect(dueState("2026-12-29", "2026-12-30")).toBe("overdue");
    expect(dueState("2026-12-30", "2026-12-30")).toBe("soon");
    expect(dueState("2027-01-01", "2026-12-30")).toBe("soon");
    expect(dueState("2027-01-02", "2026-12-30")).toBe("later");
  });
});
