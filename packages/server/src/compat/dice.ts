/** 有编号的随机：编号一样，每次掷出来的都一样（部署-29）。 */
export interface Dice {
  below: (max: number) => number;
  chance: (percent: number) => boolean;
  /** 没有可选的时为 undefined */
  pick: <T>(from: readonly T[]) => T | undefined;
  /** 编号，和程序自己用的是同一种写法 */
  id: () => `${string}-${string}-${string}-${string}-${string}`;
}

const [STEP, WHOLE, PERCENT, HEX] = [0x6d2b79f5, 2 ** 32, 100, 16];

export function diceOf(seed: number): Dice {
  let state = seed;
  // mulberry32：短小，够均匀，不用来保密。
  const roll = () => {
    state = (state + STEP) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / WHOLE;
  };
  const below = (max: number) => Math.floor(roll() * max);
  const hex = (length: number) => Array.from({ length }, () => below(HEX).toString(HEX)).join("");
  return { below, chance: (percent) => below(PERCENT) < percent, pick: (from) => from[below(from.length)], id: () => `${hex(8)}-${hex(4)}-4${hex(3)}-a${hex(3)}-${hex(12)}` };
}
