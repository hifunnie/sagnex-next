import { describe, expect, it } from "vitest";
import { holdOrder } from "./hold";

const hold = (held: string, fresh: string) => holdOrder([...held], [...fresh]).join("");

describe("聚焦-19 停着时位置不变", () => {
  it("次序变了，原来的都不动", () => expect(hold("abc", "cab")).toBe("abc"));
  it("没有了的去掉，其余不动", () => expect(hold("abcd", "dca")).toBe("acd"));
  it("新出现的放到它该在的位置", () => {
    expect(hold("abc", "xabc")).toBe("xabc");
    expect(hold("abc", "abxc")).toBe("abxc");
    expect(hold("abc", "cxyab")).toBe("abcxy");
    expect(hold("", "ab")).toBe("ab");
  });
});
