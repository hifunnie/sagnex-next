import { type AnyCommand, type CommandInput, commandInputs, joiningLinks, lossesOf, pastNews, unfinishedBefore, type Workspace } from "@sagnex/domain";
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
  input: { id: "t9", title: " 新任务 ", description: null, priority: "normal", dueAt: null, status: "todo", place: { kind: "in-stream", streamId: "s1" }, ...change },
});
const status = (id: string, from: Workspace["tasks"][0]["status"], to: Workspace["tasks"][0]["status"]): AnyCommand => ({ name: "set-task-status", input: { id, from, to } });
const remove = (id: string, rest?: "join" | "cut"): AnyCommand => ({ name: "delete-task", input: rest ? { id, rest } : { id } });

describe("任务", () => {
  it("任务-1 流-0 直接挂在任务流下面，或接在某个任务前后", () => {
    const alone = runAndUndo(newTask());
    expect(alone.tasks.find((task) => task.id === "t9")).toMatchObject({ title: "新任务", streamId: "s1" });
    expect(links(alone)).toBe("t1t2 t2t3");
    expect(links(runAndUndo(newTask({ place: { kind: "after", taskId: "t1" } })))).toBe("t1t2 t1t9 t2t3");
    expect(links(runAndUndo(newTask({ place: { kind: "before", taskId: "t1" } })))).toBe("t1t2 t2t3 t9t1");
    expect(() => run(newTask({ place: { kind: "in-stream", streamId: "无" } }))).toThrow("不在了");
    run(newTask());
    expect(run(newTask())).toBeNull();
  });

  it("任务-1 备注-1 新建时可以顺手写一条备注，一起撤销；空白的不行", () => {
    const made = runAndUndo(newTask({ note: " 问过客服 " }));
    expect(made.notes.filter((note) => note.targetId === "t9")).toMatchObject([{ targetType: "task", content: "问过客服" }]);
    expect(runAndUndo(newTask()).notes).toEqual(read().notes);
    expect(() => run(newTask({ note: " " }))).toThrow();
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
    expect(joiningLinks(read(), "t2", "")).toHaveLength(4);
    const joined = runAndUndo(remove("t2"));
    expect(links(joined)).toBe("t1t3 t1y xt3 xy");
    expect(new Set(["t1", "t3", "x", "y"].map((id) => streamOf(joined, id)))).toEqual(new Set(["s1"]));
  });

  it("任务-6 选断开时后面的没有前一步了，仍在原来的任务流；绕别的路仍有先后时不用选，也不加连接", () => {
    const cut = runAndUndo(remove("t2", "cut"));
    expect([links(cut), streamOf(cut, "t1"), streamOf(cut, "t3")]).toEqual(["", "s1", "s1"]);
    expect(cut.streams).toEqual(read().streams);
    run(newTask({ place: { kind: "after", taskId: "t1" } }));
    run({ name: "link-tasks", input: { fromTaskId: "t9", toTaskId: "t3" } });
    expect(joiningLinks(read(), "t2", "")).toEqual([]);
    expect(links(runAndUndo(remove("t2")))).toBe("t1t9 t9t3");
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

  it("连接-2 后一步在别的任务流里时，它和它后面的移过来，留在原处的前一步断开", () => {
    const before = read();
    const after = runAndUndo({ name: "link-tasks", input: { fromTaskId: "t4", toTaskId: "t2", description: "先定目标" } });
    expect(["t1", "t2", "t3", "t4"].map((id) => streamOf(after, id))).toEqual(["s1", "s2", "s2", "s2"]);
    expect(links(after)).toBe("t2t3 t4t2");
    // 两条都还在，写给任务流的不动，写给任务的跟着走。
    expect([after.streams, after.notes]).toEqual([before.streams, before.notes]);
    const emptied = (choice?: "delete") => runAndUndo({ name: "link-tasks", input: { fromTaskId: "t4", toTaskId: "t1", ...(choice && { emptied: choice }) } }).streams.map((row) => row.id);
    expect([emptied(), emptied("delete")]).toEqual([["s1", "s2"], ["s2"]]);
  });

  it("连接-6 连接-7 整条接到任务后面，节点消失，写过的内容转给这个任务", () => {
    run({ name: "update-stream", input: { id: "s2", from: { title: null, description: null }, to: { title: "明年计划", description: "乙" } } });
    run({ name: "add-note", input: { id: "n9", targetType: "stream", targetId: "s2", content: "留着" } });
    const after = runAndUndo({ name: "attach-stream", input: { taskId: "t1", streamId: "s2", description: " 先有数据 " } });
    expect([after.streams.map((row) => row.id), links(after)]).toEqual([["s1"], "t1t2 t1t4 t2t3"]);
    expect(after.hardLinks.find((row) => row.toTaskId === "t4")?.description).toBe("先有数据");
    expect(after.notes.filter((row) => row.targetId === "t1").map((row) => row.content).toSorted()).toEqual(["来自任务流“明年计划”\n乙", "留着"].toSorted());
    expect(() => run({ name: "attach-stream", input: { taskId: "t1", streamId: "s1" } })).toThrow("本来就在");
  });

  it("关联-4 合并后重复的、变成有先后的软关联自动去掉，撤销后都回来", () => {
    start((ws) => {
      const [soft] = ws.softLinks;
      // 编号小的会先写入：合并后它变得和 l9 一样，不能因为 l9 还没删就写不进去
      ws.softLinks = [
        { ...soft!, id: "l1", fromType: "stream", fromId: "s2", toType: "card", toId: "c1" },
        { ...soft!, id: "l2", fromType: "task", fromId: "t1", toType: "task", toId: "t4" },
        { ...soft!, id: "l9", fromType: "card", fromId: "c1", toType: "stream", toId: "s1" },
      ];
    });
    expect(runAndUndo({ name: "merge-streams", input: { id: "s2", intoId: "s1" } }).softLinks.map((row) => row.id)).toEqual(["l1", "l2"]);
    // 同一条任务流里排了先后，也一样去掉。
    run({ name: "merge-streams", input: { id: "s2", intoId: "s1" } });
    expect(runAndUndo({ name: "link-tasks", input: { fromTaskId: "t3", toTaskId: "t4" } }).softLinks.map((row) => row.id)).toEqual(["l1"]);
  });

  it("连接-3 连接-4 断开只去掉先后，两边都留在原来的任务流，不会多出任务流", () => {
    const after = runAndUndo({ name: "unlink-tasks", input: { fromTaskId: "t1", toTaskId: "t2" } });
    expect([links(after), streamOf(after, "t1"), streamOf(after, "t2")]).toEqual(["t2t3", "s1", "s1"]);
    expect(after.streams).toEqual(read().streams);
    expect(run({ name: "unlink-tasks", input: { fromTaskId: "t3", toTaskId: "t1" } })).toBeNull();
  });
});

describe("先后的说明", () => {
  it("连接-5 连接时可以写，之后能改，断开后一起去掉，最多 140 字", () => {
    const ends = { fromTaskId: "t1", toTaskId: "t3" };
    const aboutOf = (ws: Workspace) => ws.hardLinks.find((row) => row.fromTaskId === "t1" && row.toTaskId === "t3")?.description;
    expect(aboutOf(runAndUndo({ name: "link-tasks", input: ends }))).toBeNull();
    expect(() => run({ name: "link-tasks", input: { ...ends, description: "长".repeat(141) } })).toThrow();
    run({ name: "link-tasks", input: { ...ends, description: " 先有数据 " } });
    expect(aboutOf(read())).toBe("先有数据");
    expect(aboutOf(runAndUndo({ name: "update-link", input: { ...ends, from: "先有数据", to: " " } }))).toBeNull();
    expect(() => run({ name: "update-link", input: { ...ends, from: "旧的", to: "x" } })).toThrow("别处改过");
    expect(() => run({ name: "update-link", input: { fromTaskId: "t3", toTaskId: "t1", from: null, to: "x" } })).toThrow("不在了");
    expect(aboutOf(runAndUndo({ name: "unlink-tasks", input: ends }))).toBeUndefined();
  });
});

describe("移到另一条任务流", () => {
  const move = (id: string, streamId: string, emptied?: "keep" | "delete"): AnyCommand => ({ name: "move-task", input: emptied ? { id, streamId, emptied } : { id, streamId } });

  it("流-8 它和后面的一起移，留在原处的前一步断开，备注和关联跟着任务走", () => {
    const after = runAndUndo(move("t2", "s2"));
    expect(["t1", "t2", "t3"].map((id) => streamOf(after, id))).toEqual(["s1", "s2", "s2"]);
    expect([links(after), after.notes]).toEqual(["t2t3", read().notes]);
    run({ name: "set-archived", input: { type: "stream", id: "s2", archived: true } });
    expect(() => run(move("t3", "s2"))).toThrow("请先恢复");
  });

  it("流-8 移空了默认留着，选了才一起删除；还有任务时不会删", () => {
    expect(runAndUndo(move("t1", "s2")).streams.map((row) => row.id)).toEqual(["s1", "s2"]);
    run({ name: "add-note", input: { id: "n9", targetType: "stream", targetId: "s1", content: "备注" } });
    const gone = runAndUndo(move("t1", "s2", "delete"));
    expect([gone.streams.map((row) => row.id), gone.notes.map((row) => row.id)]).toEqual([["s2"], ["n1"]]);
    run({ name: "unlink-tasks", input: { fromTaskId: "t1", toTaskId: "t2" } });
    expect(runAndUndo(move("t1", "s2", "delete")).streams).toHaveLength(2);
  });

  it("流-7 移空后，什么都没写的任务流自动消失", () => {
    expect(runAndUndo(move("t4", "s1")).streams.map((row) => row.id)).toEqual(["s1"]);
  });

  it("关联-4 移动后变成任务流和它里面的任务的关联去掉；以前就是这样的留着，也不能再新建（关联-2）", () => {
    // l1 是 t4 和 s1。
    expect(runAndUndo(move("t4", "s1")).softLinks).toEqual([]);
    start((ws) => void ws.softLinks.push({ ...ws.softLinks[0]!, id: "old", fromId: "t1" }));
    expect(runAndUndo({ name: "merge-streams", input: { id: "s2", intoId: "s1" } }).softLinks.map((row) => row.id)).toEqual(["old"]);
    expect(() => run({ name: "add-soft-link", input: { id: "l9", fromType: "stream", fromId: "s1", toType: "task", toId: "t2", description: null } })).toThrow("本来就属于");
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

  it("关联-2 不能和自己、已经有先后的任务关联，换个方向也算重复；同一条任务流里没有先后的可以", () => {
    expect(() => run(link("t4", "t4"))).toThrow("自己");
    expect(() => run(link("t1", "t3"))).toThrow("已经有先后");
    run(newTask());
    expect(runAndUndo(link("t9", "t1")).softLinks).toHaveLength(2);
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
