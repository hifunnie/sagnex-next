import { type AnyCommand, breaksWithout, type CommandInput, commandInputs, joiningLinks, lossesOf, pastNews, unfinishedBefore, type Workspace } from "@sagnex/domain";
import { beforeEach, describe, expect, it } from "vitest";
import { startCommands } from "./testing.ts";

let run: ReturnType<typeof startCommands>["run"];
let read: ReturnType<typeof startCommands>["read"];
let undo: ReturnType<typeof startCommands>["undo"];
let runAndUndo: ReturnType<typeof startCommands>["runAndUndo"];
const start = (change?: (ws: Workspace) => void) => void ({ run, read, undo, runAndUndo } = startCommands(change));
beforeEach(() => start());

const streamOf = (ws: Workspace, id: string) => ws.tasks.find((task) => task.id === id)?.streamId;
const eventsOf = (ws: Workspace, id: string) => ws.statusEvents.filter((event) => event.taskId === id).toSorted((a, b) => a.seq - b.seq);
const links = (ws: Workspace) => ws.hardLinks.map((link) => `${link.fromTaskId}${link.toTaskId}`).toSorted().join(" ");
const newTask = (change: Partial<CommandInput<"create-task">> = {}): AnyCommand => ({
  name: "create-task",
  input: { id: "t9", title: " 新任务 ", description: null, priority: "normal", dueAt: null, status: "todo", place: { kind: "new-stream", cardId: "c1" }, ...change },
});
const status = (id: string, from: Workspace["tasks"][0]["status"], to: Workspace["tasks"][0]["status"]): AnyCommand => ({ name: "set-task-status", input: { id, from, to } });
const remove = (id: string, rest?: "join" | "split"): AnyCommand => ({ name: "delete-task", input: rest ? { id, rest } : { id } });

describe("任务", () => {
  it("任务-1 流-1 可以单独一条、放进空任务流、接在某个任务前后", () => {
    const alone = runAndUndo(newTask());
    expect(alone.tasks.find((task) => task.id === "t9")?.title).toBe("新任务");
    expect(alone.streams.find((row) => row.id === streamOf(alone, "t9"))).toMatchObject({ cardId: "c1", title: null });
    expect(links(runAndUndo(newTask({ place: { kind: "after", taskId: "t1" } })))).toBe("t1t2 t1t9 t2t3");
    expect(links(runAndUndo(newTask({ place: { kind: "before", taskId: "t1" } })))).toBe("t1t2 t2t3 t9t1");
    expect(() => run(newTask({ place: { kind: "empty-stream", streamId: "s1" } }))).toThrow("接在哪个任务");
    start((ws) => ws.streams.push({ ...ws.streams[0]!, id: "s3" }));
    expect(streamOf(runAndUndo(newTask({ place: { kind: "empty-stream", streamId: "s3" } })), "t9")).toBe("s3");
    run(newTask());
    expect(run(newTask())).toBeNull();
  });

  it("任务-1 记录-4 初始只能是待开始或进行中；直接进行中时也有一条记录", () => {
    expect(eventsOf(runAndUndo(newTask()), "t9")).toEqual([]);
    expect(eventsOf(runAndUndo(newTask({ status: "in_progress" })), "t9")).toMatchObject([{ fromStatus: "todo", toStatus: "in_progress", seq: 1 }]);
    expect(() => run(newTask({ status: "done" as "todo" }))).toThrow();
  });

  it("任务-2 改名称、说明、优先级、截止日期，只到日", () => {
    const edit = (from: object, to: object): AnyCommand => ({ name: "update-task", input: { id: "t2", from, to } });
    const to = { title: "做幻灯片", description: "十页", priority: "high", dueAt: "2027-01-06" };
    expect(runAndUndo(edit({ title: "制作幻灯片", description: null, priority: "normal", dueAt: null }, to)).tasks.find((task) => task.id === "t2")).toMatchObject(to);
    expect(() => run(edit({ title: "旧名称" }, { title: "x" }))).toThrow("别处改过");
    expect(() => run(edit({ title: "制作幻灯片" }, { title: " " }))).toThrow();
    expect(() => run(edit({ dueAt: null }, { dueAt: "2027-02-30" }))).toThrow();
  });

  it("任务-3 记录-1 记录-3 四种状态可以任意互换，每次留下一条接得上的记录", () => {
    const all = ["todo", "in_progress", "paused", "done"] as const;
    for (const from of all) {
      for (const to of all.filter((row) => row !== from)) {
        start();
        if (from !== "todo") run(status("t3", "todo", from));
        const after = runAndUndo(status("t3", from, to));
        expect(eventsOf(after, "t3").at(-1)).toMatchObject({ fromStatus: from, toStatus: to });
        expect(after.tasks.find((task) => task.id === "t3")?.completedAt !== null).toBe(to === "done");
      }
    }
    expect(run(status("t2", "todo", "paused"))).toBeNull();
    expect(() => run(status("t2", "todo", "done"))).toThrow("别处改过");
    expect(Object.keys(commandInputs).filter((name) => name.includes("event"))).toEqual([]);
  });

  it("任务-4 前一步没做完时能提醒，但不拦住", () => {
    expect(unfinishedBefore(read(), "t3").map((task) => task.id)).toEqual(["t2"]);
    expect(unfinishedBefore(read(), "t2")).toEqual([]);
    expect(run(status("t3", "todo", "done"))).not.toBeNull();
  });

  it("任务-5 总-4 删除时连带的内容一起删，事先能说明会删掉多少", () => {
    run({ name: "add-soft-link", input: { id: "l2", fromType: "task", fromId: "t2", toType: "card", toId: "c1", description: null } });
    expect(lossesOf(read(), "task", "t2")).toEqual({ notes: 1, statusEvents: 1, softLinks: 1 });
    const after = runAndUndo(remove("t2"));
    expect([after.tasks.length, after.notes.length, after.softLinks.length, eventsOf(after, "t2").length]).toEqual([3, 0, 1, 0]);
    expect(lossesOf(read(), "card", "c1").softLinks).toBe(2);
  });

  it("任务-6 删除中间的任务，默认把每个前一步接到每个后一步", () => {
    run(newTask({ id: "x", place: { kind: "before", taskId: "t2" } }));
    run(newTask({ id: "y", place: { kind: "after", taskId: "t2" } }));
    expect(breaksWithout(read(), "t2")).toBe(true);
    const joined = runAndUndo(remove("t2"));
    expect(links(joined)).toBe("t1t3 t1y xt3 xy");
    expect(new Set(["t1", "t3", "x", "y"].map((id) => streamOf(joined, id)))).toEqual(new Set(["s1"]));
  });

  it("任务-6 选断开时拆成几条；本来就不会断开时不用选，也不加连接", () => {
    const cut = runAndUndo(remove("t2", "split"));
    expect(links(cut)).toBe("");
    expect(streamOf(cut, "t1")).not.toBe(streamOf(cut, "t3"));
    run({ name: "link-tasks", input: { fromTaskId: "t1", toTaskId: "t3" } });
    expect(breaksWithout(read(), "t2")).toBe(false);
    expect(joiningLinks(read(), "t2", "")).toEqual([]);
    expect(links(runAndUndo(remove("t2")))).toBe("t1t3");
    expect(breaksWithout(read(), "t4")).toBe(false);
  });

  it("流-7 最后一个任务删除后，空白的任务流自动消失，有名称或备注的留下", () => {
    run({ name: "delete-soft-link", input: { id: "l1" } });
    expect(runAndUndo(remove("t4")).streams.map((row) => row.id)).toEqual(["s1"]);
    run({ name: "add-note", input: { id: "n9", targetType: "stream", targetId: "s2", content: "留着" } });
    expect(runAndUndo(remove("t4")).streams).toHaveLength(2);
  });
});

describe("连先后", () => {
  it("连接-1 不能重复，不能绕成一圈，可以分支和汇合", () => {
    const link = (fromTaskId: string, toTaskId: string): AnyCommand => ({ name: "link-tasks", input: { fromTaskId, toTaskId } });
    const before = read();
    expect(() => run(link("t3", "t1"))).toThrow("一圈");
    expect(() => run(link("t1", "t2"))).toThrow("已经连好");
    expect(read()).toEqual(before);
    expect(links(runAndUndo(link("t1", "t3")))).toBe("t1t2 t1t3 t2t3");
  });

  it("连接-2 流-4 流-0 连接两条任务流会合并，留下前一步那条，备注和软关联移过去", () => {
    start((ws) => {
      ws.streams[0]!.description = "甲";
      Object.assign(ws.streams[1]!, { title: "明年计划", description: "乙" });
      ws.notes.push({ ...ws.notes[0]!, id: "n2", targetType: "stream", targetId: "s2" });
      ws.softLinks = [{ ...ws.softLinks[0]!, fromType: "stream", fromId: "s2", toType: "card", toId: "c1" }];
    });
    const merged = runAndUndo({ name: "link-tasks", input: { fromTaskId: "t3", toTaskId: "t4" } });
    expect(merged.streams).toMatchObject([{ id: "s1", title: "汇报材料", description: "甲\n乙" }]);
    expect(merged.notes.find((note) => note.id === "n2")?.targetId).toBe("s1");
    expect(merged.softLinks).toMatchObject([{ fromId: "s1" }]);
    const other = runAndUndo({ name: "link-tasks", input: { fromTaskId: "t4", toTaskId: "t1" } });
    expect(other.streams).toMatchObject([{ id: "s2", title: "明年计划", description: "乙\n甲" }]);
  });

  it("关联-4 合并后重复的、同一条任务流里两个任务的软关联自动去掉，撤销后都回来", () => {
    start((ws) => {
      const [soft] = ws.softLinks;
      // 编号小的会先写入：合并后它变得和 l9 一样，不能因为 l9 还没删就写不进去
      ws.softLinks = [
        { ...soft!, id: "l1", fromType: "stream", fromId: "s2", toType: "card", toId: "c1" },
        { ...soft!, id: "l2", fromType: "task", fromId: "t1", toType: "task", toId: "t4" },
        { ...soft!, id: "l9", fromType: "card", fromId: "c1", toType: "stream", toId: "s1" },
      ];
    });
    expect(runAndUndo({ name: "link-tasks", input: { fromTaskId: "t3", toTaskId: "t4" } }).softLinks.map((row) => row.id)).toEqual(["l1"]);
  });

  it("连接-3 断开后仍连在一起的，任务流不变", () => {
    run({ name: "link-tasks", input: { fromTaskId: "t1", toTaskId: "t3" } });
    const after = runAndUndo({ name: "unlink-tasks", input: { fromTaskId: "t1", toTaskId: "t2" } });
    expect(after.streams).toEqual(read().streams);
    expect(run({ name: "unlink-tasks", input: { fromTaskId: "t3", toTaskId: "t1" } })).toBeNull();
  });

  it("连接-4 流-5 断开后多的留在原任务流，一样多时断开留前一步、删除留最早创建的", () => {
    const more = runAndUndo({ name: "unlink-tasks", input: { fromTaskId: "t1", toTaskId: "t2" } });
    expect([streamOf(more, "t2"), streamOf(more, "t3")]).toEqual(["s1", "s1"]);
    expect(more.streams.find((row) => row.id === streamOf(more, "t1"))?.title).toBeNull();
    start((ws) => {
      ws.tasks[0]!.createdAt = "2026-12-01T09:00:00.000Z";
    });
    expect(streamOf(runAndUndo(remove("t2", "split")), "t3")).toBe("s1");
    run(remove("t3"));
    expect(streamOf(runAndUndo({ name: "unlink-tasks", input: { fromTaskId: "t1", toTaskId: "t2" } }), "t1")).toBe("s1");
  });
});

describe("状态记录和备注", () => {
  it("记录-2 原因在切换状态时一起写下，可以不写，最多 140 字；没有单独改原因的操作", () => {
    const change = (desc?: string): AnyCommand => ({ name: "set-task-status", input: { id: "t2", from: "paused", to: "done", desc } });
    expect(eventsOf(runAndUndo(change(" 数据齐了 ")), "t2").at(-1)).toMatchObject({ toStatus: "done", desc: "数据齐了" });
    expect(eventsOf(runAndUndo(change(" ")), "t2").at(-1)).toMatchObject({ toStatus: "done", desc: null });
    expect(eventsOf(runAndUndo(change()), "t2").at(-1)).toMatchObject({ toStatus: "done", desc: null });
    expect(() => run(change("长".repeat(141)))).toThrow();
    expect(Object.keys(commandInputs).filter((name) => name.includes("reason"))).toEqual([]);
  });

  it("记录-5 撤销状态变化会去掉那条记录，手动改回去算新的变化", () => {
    const before = read();
    const step = run(status("t2", "paused", "done"));
    expect(eventsOf(read(), "t2")).toHaveLength(2);
    undo(step);
    expect(read()).toEqual(before);
    run(status("t2", "paused", "done"));
    run(status("t2", "done", "paused"));
    expect(eventsOf(read(), "t2")).toHaveLength(3);
  });

  it("备注-1 可以写给卡片、任务流或任务，重复提交只写一次", () => {
    for (const [targetType, targetId] of [["card", "c1"], ["stream", "s1"], ["task", "t1"]] as const) {
      const add: AnyCommand = { name: "add-note", input: { id: `n-${targetId}`, targetType, targetId, content: " 想法 " } };
      expect(runAndUndo(add).notes.find((note) => note.id === `n-${targetId}`)).toMatchObject({ content: "想法", targetId, updatedAt: null });
      run(add);
      expect(run(add)).toBeNull();
    }
    expect(() => run({ name: "add-note", input: { id: "n9", targetType: "task", targetId: "无", content: "x" } })).toThrow("不在了");
    expect(() => run({ name: "add-note", input: { id: "n9", targetType: "task", targetId: "t1", content: " " } })).toThrow();
  });

  it("备注-2 修改后写下的时间不变，“过去”里按写下的时间出现，内容是改后的", () => {
    const [old] = read().notes;
    const after = runAndUndo({ name: "update-note", input: { id: "n1", from: "第三页待确认", to: "第四页待确认" } });
    expect(after.notes[0]).toMatchObject({ content: "第四页待确认", createdAt: old!.createdAt });
    expect(after.notes[0]?.updatedAt).not.toBeNull();
    expect(pastNews(after).find((row) => row.status === null)).toMatchObject({ at: old!.createdAt, text: "第四页待确认" });
    expect(run({ name: "update-note", input: { id: "n1", from: "第三页待确认", to: "第三页待确认 " } })).toBeNull();
    expect(() => run({ name: "update-note", input: { id: "n1", from: "旧的", to: "x" } })).toThrow("别处改过");
    expect(() => run({ name: "update-note", input: { id: "无", from: "a", to: "b" } })).toThrow("不在了");
  });

  it("备注-3 删除后可以撤销", () => {
    expect(runAndUndo({ name: "delete-note", input: { id: "n1", rev: 1 } }).notes).toEqual([]);
    expect(() => run({ name: "delete-note", input: { id: "n1", rev: 9 } })).toThrow("别处改过");
    expect(run({ name: "delete-note", input: { id: "无", rev: 1 } })).toBeNull();
  });
});

describe("软关联", () => {
  const link = (fromId: string, toId: string, id = "l9"): AnyCommand => ({
    name: "add-soft-link",
    input: { id, fromType: fromId === "c1" ? "card" : "task", fromId, toType: "task", toId, description: " 参考 " },
  });

  it("关联-1 可以任意搭配，包括卡片和它自己里面的任务", () => {
    expect(runAndUndo(link("t4", "t2")).softLinks.find((row) => row.id === "l9")?.description).toBe("参考");
    expect(runAndUndo(link("c1", "t2")).softLinks).toHaveLength(2);
  });

  it("关联-2 不能和自己、同一条任务流里的任务关联，换个方向也算重复", () => {
    expect(() => run(link("t4", "t4"))).toThrow("自己");
    expect(() => run(link("t1", "t3"))).toThrow("同一条任务流");
    expect(() => run(link("t4", "无"))).toThrow("不在了");
    run(link("t4", "t2"));
    expect(run(link("t4", "t2"))).toBeNull();
    expect(() => run(link("t2", "t4", "l8"))).toThrow("已经关联过");
  });

  it("关联-3 修改说明、解除", () => {
    expect(runAndUndo({ name: "update-soft-link", input: { id: "l1", from: "有关", to: null } }).softLinks[0]?.description).toBeNull();
    expect(runAndUndo({ name: "delete-soft-link", input: { id: "l1" } }).softLinks).toEqual([]);
    expect(() => run({ name: "update-soft-link", input: { id: "无", from: null, to: null } })).toThrow("不在了");
  });

  it("归档-4 一端已归档时不能修改或解除，删除另一端时一起去掉", () => {
    run({ name: "set-archived", input: { type: "stream", id: "s1", archived: true } });
    expect(() => run({ name: "delete-soft-link", input: { id: "l1" } })).toThrow("请先恢复");
    expect(() => run({ name: "update-soft-link", input: { id: "l1", from: "有关", to: "x" } })).toThrow("请先恢复");
    expect(runAndUndo(remove("t4")).softLinks).toEqual([]);
  });
});
