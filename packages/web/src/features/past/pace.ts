/*
 * 过去-5：播放时自己调快慢。
 * 时间条走的是日子，播放走的是秒；这里把两边对应起来：有事的地方慢，没事的地方快。
 */

const DAY_MS = 86_400_000;
/** 1 倍速、没有事时，每秒走几天 */
const DAYS_PER_SECOND = 2.2;
/** 每件事出现后至少留几秒 */
const HOLD_SECONDS = 1;
/** 连着很多天没事时，最多用几秒带过 */
const QUIET_SECONDS = 1.6;

/** 每件事在哪一刻出现。同一时刻的几件依次错开 1 毫秒，才能一件一件出现。 */
export function apart(times: readonly number[]): number[] {
  let last = -Infinity;
  return times.map((time) => (last = Math.max(time, last + 1)));
}

export interface Pace {
  /** 从头放到尾要几秒 */
  total: number;
  timeAt: (seconds: number) => number;
  secondsAt: (time: number) => number;
}

/** moments 是每件事出现的时刻，从早到晚。 */
export function createPace(moments: readonly number[], start: number, end: number): Pace {
  const stops = [{ time: start, seconds: 0 }];
  let total = 0;
  for (const time of [...moments.filter((moment) => moment > start && moment < end), end]) {
    const from = stops.at(-1)?.time ?? start;
    const said = moments.some((moment) => moment <= from);
    total += Math.max(said ? HOLD_SECONDS : 0, Math.min(QUIET_SECONDS, (time - from) / DAY_MS / DAYS_PER_SECOND));
    stops.push({ time, seconds: total });
  }
  /** 在哪两站之间，按比例换成另一边的数 */
  const convert = (value: number, by: "time" | "seconds", to: "time" | "seconds") => {
    const index = stops.findIndex((stop) => stop[by] > value);
    const [a, b] = [stops.at(index < 0 ? -1 : Math.max(0, index - 1)), stops.at(index)];
    if (!a || !b || a === b) return a?.[to] ?? 0;
    return a[to] + ((value - a[by]) / (b[by] - a[by])) * (b[to] - a[to]);
  };
  return { total, timeAt: (seconds) => convert(seconds, "seconds", "time"), secondsAt: (time) => convert(time, "time", "seconds") };
}
