import { expect, it } from "vitest";
import { formatDue, formatMoment, formatSize } from "./format";

it("截止日期的写法：逾期、三天内、以后，做完的不提醒", () => {
  const today = "2026-12-30";
  expect(formatDue("2026-12-28", today)).toBe("逾期 2 天");
  expect(["2026-12-30", "2026-12-31", "2027-01-01"].map((day) => formatDue(day, today))).toEqual(["今天截止", "明天截止", "后天截止"]);
  expect(formatDue("2027-01-08", today)).toBe("01-08 截止");
  expect(formatDue("2026-12-28", today, true)).toBe("12-28 截止");
});

it("时刻按这台电脑的时区写，不是今年的带上年份", () => {
  expect(formatMoment(new Date(2026, 11, 28, 9, 5).toISOString(), "2026-12-30")).toBe("12-28 09:05");
  expect(formatMoment(new Date(2025, 11, 28, 9, 5).toISOString(), "2026-12-30")).toBe("2025-12-28 09:05");
});

it("文件大小用合适的单位", () => {
  expect([0, 860, 1000, 31_400, 1_240_000, 25_000_000, 3_000_000_000].map(formatSize)).toEqual(["0 B", "860 B", "1 KB", "31 KB", "1.2 MB", "25 MB", "3.0 GB"]);
});
