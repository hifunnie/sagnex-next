import { expect, it } from "vitest";
import { formatDue } from "./format";

it("截止日期的写法：逾期、三天内、以后，做完的不提醒", () => {
  const today = "2026-12-30";
  expect(formatDue("2026-12-28", today)).toBe("逾期 2 天");
  expect(["2026-12-30", "2026-12-31", "2027-01-01"].map((day) => formatDue(day, today))).toEqual(["今天截止", "明天截止", "后天截止"]);
  expect(formatDue("2027-01-08", today)).toBe("01-08 截止");
  expect(formatDue("2026-12-28", today, true)).toBe("12-28 截止");
});
