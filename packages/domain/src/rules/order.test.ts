import { describe, expect, it } from "vitest";
import { connectedGroups, hasLoop, inOrder, sortByOrder, wouldLoop } from "./order.ts";

const link = (path: string) => ({ fromTaskId: path[0]!, toTaskId: path[1]! });
/** 有分支又汇合：a → b → d，a → c → d */
const diamond = ["ab", "ac", "bd", "cd"].map(link);

describe("先后顺序", () => {
  it("连接-1 加连接前能看出会不会绕圈", () => {
    expect(wouldLoop(diamond, "d", "a")).toBe(true);
    expect(wouldLoop(diamond, "a", "a")).toBe(true);
    expect(wouldLoop(diamond, "a", "d")).toBe(false);
    expect(wouldLoop(diamond, "d", "e")).toBe(false);
  });

  it("关联-2 隔着别的任务也算有先后，并排的不算", () => {
    expect([inOrder(diamond, "a", "d"), inOrder(diamond, "d", "a"), inOrder(diamond, "b", "c")]).toEqual([true, true, false]);
  });

  it("能发现已有的圈", () => {
    expect(hasLoop([])).toBe(false);
    expect(hasLoop(diamond)).toBe(false);
    expect(hasLoop([...diamond, link("db")])).toBe(true);
    expect(hasLoop(["ab", "ba"].map(link))).toBe(true);
  });

  it("按是否连在一起分组", () => {
    expect(connectedGroups(["a", "b", "c", "d"], diamond)).toHaveLength(1);
    expect(connectedGroups(["a", "b", "c"], [link("ab")])).toEqual([["a", "b"], ["c"]]);
    expect(connectedGroups([], [])).toEqual([]);
  });

  it("排列时先后关系优先，其次看创建时间", () => {
    const task = (id: string, day: number) => ({ id, createdAt: `2026-12-0${day}T00:00:00.000Z` });
    const tasks = [task("d", 1), task("c", 2), task("b", 3), task("a", 4)];
    expect(sortByOrder(tasks, diamond).map(({ id }) => id)).toEqual(["a", "c", "b", "d"]);
    expect(sortByOrder(tasks, []).map(({ id }) => id)).toEqual(["d", "c", "b", "a"]);
    expect(() => sortByOrder(tasks, ["ab", "ba"].map(link))).toThrow("绕成了一圈");
  });
});
