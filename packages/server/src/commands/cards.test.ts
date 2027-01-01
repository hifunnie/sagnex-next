import { type AnyCommand, pausedTogether, type Workspace } from "@sagnex/domain";
import { beforeEach, describe, expect, it } from "vitest";
import { startCommands } from "./testing.ts";

let run: ReturnType<typeof startCommands>["run"];
let read: ReturnType<typeof startCommands>["read"];
let undo: ReturnType<typeof startCommands>["undo"];
let runAndUndo: ReturnType<typeof startCommands>["runAndUndo"];
const start = (change?: (ws: Workspace) => void) => void ({ run, read, undo, runAndUndo } = startCommands(change));
beforeEach(() => start());

const LATER = "2026-12-09T00:00:00.000Z";
const archive = (type: "card" | "stream", id: string, archived = true): AnyCommand => ({ name: "set-archived", input: { type, id, archived } });
const status = (id: string, from: "todo" | "in_progress" | "paused", to: "in_progress" | "paused" | "done"): AnyCommand => ({
  name: "set-task-status",
  input: { id, from, to },
});
/** 再加一张空卡片 c2，里面有一条空任务流 s9，写了备注，有软关联。 */
const withEmptyCard = (ws: Workspace) => {
  ws.cards.push({ ...ws.cards[0]!, id: "c2", title: "灵感" });
  ws.streams.push({ ...ws.streams[0]!, id: "s9", cardId: "c2" });
  ws.notes.push({ ...ws.notes[0]!, id: "n2", targetType: "stream", targetId: "s9" }, { ...ws.notes[0]!, id: "n3", targetType: "card", targetId: "c2" });
  ws.softLinks.push({ ...ws.softLinks[0]!, id: "l2", fromType: "card", fromId: "c2", toType: "task", toId: "t1" });
  ws.cardTags.push({ ...ws.cardTags[0]!, cardId: "c2" });
};

describe("卡片", () => {
  it("卡片-1 新建时说明和标签可选，里面没有任务流，重复提交只建一次", () => {
    const card = { id: "c9", title: " 搬家 ", description: " ", tagIds: ["g1"] };
    const after = runAndUndo({ name: "create-card", input: card });
    expect(after.cards.find((row) => row.id === "c9")).toMatchObject({ title: "搬家", description: null });
    expect(after.streams).toHaveLength(2);
    expect(after.cardTags).toHaveLength(2);
    run({ name: "create-card", input: card });
    expect(run({ name: "create-card", input: card })).toBeNull();
    run({ name: "create-card", input: { ...card, id: "c8", tagIds: [] } });
    expect(() => run({ name: "create-card", input: { ...card, id: "c7", title: " " } })).toThrow();
    expect(() => run({ name: "create-card", input: { ...card, id: "c7", tagIds: ["无"] } })).toThrow("标签已经不在");
  });

  it("顶-4 当场新建的标签和卡片一起保存、一起撤销，重名时都不保存", () => {
    const input = { id: "c9", title: "搬家", description: null, tagIds: ["g1", "g9"], newTags: [{ id: "g9", name: " 旅行 ", color: "amber" as const }] };
    const after = runAndUndo({ name: "create-card", input });
    expect(after.tags.find((tag) => tag.id === "g9")).toMatchObject({ name: "旅行", color: "amber" });
    expect(after.cardTags.filter((row) => row.cardId === "c9").map((row) => row.tagId)).toEqual(["g1", "g9"]);
    expect(() => run({ name: "create-card", input: { ...input, newTags: [{ ...input.newTags[0]!, name: "工作" }] } })).toThrow("已经有标签");
  });

  it("卡片-2 改名称和说明，别处刚改过时拒绝", () => {
    const edit = (from: string, to: string): AnyCommand => ({ name: "update-card", input: { id: "c1", from: { title: from }, to: { title: to } } });
    expect(runAndUndo(edit("年终总结", "总结")).cards[0]).toMatchObject({ title: "总结", rev: 2 });
    expect(runAndUndo({ name: "update-card", input: { id: "c1", from: { description: null }, to: { description: "给主管看" } } }).cards[0]?.description).toBe("给主管看");
    expect(() => run(edit("旧名称", "x"))).toThrow("别处改过");
  });

  it("卡片-3 贴上、取下标签，也可以当场新建", () => {
    expect(runAndUndo({ name: "tag-card", input: { cardId: "c1", tagId: "g1", on: false } }).cardTags).toEqual([]);
    expect(run({ name: "tag-card", input: { cardId: "c1", tagId: "g1", on: true } })).toBeNull();
    expect(runAndUndo({ name: "create-tag", input: { id: "g2", name: "生活", color: "amber", cardId: "c1" } }).cardTags).toHaveLength(2);
    expect(() => run({ name: "tag-card", input: { cardId: "c1", tagId: "无", on: true } })).toThrow("不在了");
  });

  it("卡片-4 归档-1 归档后里面的内容都不能改", () => {
    runAndUndo(archive("card", "c1"));
    run(archive("card", "c1"));
    expect(run(archive("card", "c1"))).toBeNull();
    const refused: AnyCommand[] = [
      { name: "create-task", input: { id: "t9", title: "新", description: null, priority: "normal", dueAt: null, status: "todo", place: { kind: "in-stream", streamId: "s1" } } },
      { name: "create-stream", input: { id: "s9", cardId: "c1", title: "新", description: null } },
      { name: "merge-streams", input: { id: "s2", intoId: "s1" } },
      { name: "split-stream", input: { id: "s9", taskId: "t1", title: "新" } },
      { name: "update-task", input: { id: "t2", from: { title: "制作幻灯片" }, to: { title: "x" } } },
      { name: "delete-task", input: { id: "t2" } },
      { name: "link-tasks", input: { fromTaskId: "t3", toTaskId: "t4" } },
      { name: "attach-stream", input: { taskId: "t3", streamId: "s2" } },
      { name: "unlink-tasks", input: { fromTaskId: "t1", toTaskId: "t2" } },
      { name: "add-note", input: { id: "n9", targetType: "task", targetId: "t2", content: "x" } },
      { name: "update-note", input: { id: "n1", from: "第三页待确认", to: "x" } },
      { name: "delete-note", input: { id: "n1", rev: 1 } },
      { name: "update-stream", input: { id: "s2", from: { title: null }, to: { title: "x" } } },
      { name: "delete-stream", input: { id: "s2" } },
      { name: "update-card", input: { id: "c1", from: { title: "年终总结" }, to: { title: "x" } } },
      { name: "tag-card", input: { cardId: "c1", tagId: "g1", on: false } },
      { name: "pause-card", input: { id: "c1", desc: null } },
      { name: "resume-card", input: { id: "c1" } },
      { name: "delete-card", input: { id: "c1" } },
      { name: "delete-soft-link", input: { id: "l1" } },
      status("t2", "paused", "done"),
    ];
    const before = read();
    for (const command of refused) expect(() => run(command), command.name).toThrow("请先恢复");
    expect(read()).toEqual(before);
  });

  it("归档-1 归档之前的改动，归档后不能撤销；先撤销归档就可以", () => {
    const before = read();
    const rename = run({ name: "update-task", input: { id: "t2", from: { title: "制作幻灯片" }, to: { title: "幻灯片" } } });
    const archived = run(archive("card", "c1"));
    expect(() => undo(rename)).toThrow("已经归档");
    undo(archived);
    undo(rename);
    expect(read()).toEqual(before);
  });

  it("归档-1 标签的改名、换色、合并、删除仍会影响已归档的卡片，也能撤销", () => {
    run({ name: "create-tag", input: { id: "g2", name: "生活", color: "amber", cardId: "c1" } });
    run(archive("card", "c1"));
    expect(runAndUndo({ name: "update-tag", input: { id: "g1", from: { color: "indigo" }, to: { color: "pine" } } }).tags[0]?.color).toBe("pine");
    expect(runAndUndo({ name: "merge-tags", input: { id: "g2", intoId: "g1" } }).cardTags).toHaveLength(1);
    expect(runAndUndo({ name: "delete-tag", input: { id: "g1" } }).cardTags).toHaveLength(1);
  });

  it("卡片-5 恢复卡片后，之前单独归档的任务流仍是归档的", () => {
    run(archive("stream", "s1"));
    run(archive("card", "c1"));
    run(archive("card", "c1", false));
    expect(read().cards[0]?.archivedAt).toBeNull();
    expect(read().streams.find((row) => row.id === "s1")?.archivedAt).not.toBeNull();
  });

  it("卡片-6 正在进行的任务一起暂停，共用一个原因", () => {
    run(status("t3", "todo", "in_progress"));
    run(status("t4", "todo", "in_progress"));
    const paused = runAndUndo({ name: "pause-card", input: { id: "c1", desc: " 出差 " } });
    expect(paused.statusEvents.filter((event) => event.desc === "出差").map((event) => event.taskId).toSorted()).toEqual(["t3", "t4"]);
    expect(paused.tasks.map((task) => task.status)).toEqual(["done", "paused", "paused", "paused"]);
    run({ name: "pause-card", input: { id: "c1", desc: null } });
    expect(() => run({ name: "pause-card", input: { id: "c1", desc: null } })).toThrow("没有正在进行");
  });

  it("卡片-7 只恢复上次一起暂停、之后没单独改过的任务", () => {
    expect(pausedTogether(read(), "c1")).toBeNull();
    expect(() => run({ name: "resume-card", input: { id: "c1" } })).toThrow("没有可以一起恢复");
    run(status("t3", "todo", "in_progress"));
    run(status("t4", "todo", "in_progress"));
    run({ name: "pause-card", input: { id: "c1", desc: null } });
    run(status("t4", "paused", "done"));
    expect(runAndUndo({ name: "resume-card", input: { id: "c1" } }).tasks.map((task) => task.status)).toEqual(["done", "paused", "in_progress", "done"]);
  });

  it("卡片-8 没有任务才能删，空任务流、备注、软关联一起删除", () => {
    expect(() => run({ name: "delete-card", input: { id: "c1" } })).toThrow("只能归档");
    start(withEmptyCard);
    const after = runAndUndo({ name: "delete-card", input: { id: "c2" } });
    expect([after.cards.length, after.streams.length, after.notes.length, after.softLinks.length, after.cardTags.length]).toEqual([1, 2, 1, 1, 1]);
    start((ws) => {
      withEmptyCard(ws);
      ws.streams.at(-1)!.archivedAt = LATER;
      ws.tasks.push({ ...ws.tasks[3]!, id: "t9", streamId: "s9" });
    });
    expect(() => run({ name: "delete-card", input: { id: "c2" } })).toThrow("只能归档");
  });
});

describe("任务流", () => {
  it("流-1 新建要写名称，可以同时写几个没有先后的任务，按写的次序排，也可以先空着", () => {
    const create = (title: string, tasks: { id: string; title: string }[] = []): AnyCommand => ({ name: "create-stream", input: { id: "s9", cardId: "c1", title, description: " ", tasks } });
    const made = runAndUndo(create(" 云南准备 ", [{ id: "z", title: "订酒店" }, { id: "a", title: "买保险" }]));
    expect(made.streams.find((row) => row.id === "s9")).toMatchObject({ title: "云南准备", description: null, cardId: "c1" });
    const tasks = made.tasks.filter((row) => row.streamId === "s9").toSorted((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
    expect(tasks.map((row) => [row.title, row.status])).toEqual([["订酒店", "todo"], ["买保险", "todo"]]);
    expect(made.hardLinks).toHaveLength(2);
    expect(() => run(create(" "))).toThrow();
    run(create("空的"));
    expect(run(create("空的"))).toBeNull();
  });

  it("流-4 并入另一条：先后不变、不另外加，名称用那一条的，写过的内容都留下", () => {
    run({ name: "update-stream", input: { id: "s1", from: { description: null }, to: { description: "甲" } } });
    run({ name: "add-note", input: { id: "n9", targetType: "stream", targetId: "s1", content: "留着" } });
    run({ name: "add-soft-link", input: { id: "l9", fromType: "stream", fromId: "s1", toType: "card", toId: "c1", description: null } });
    const before = read().hardLinks;
    const merged = runAndUndo({ name: "merge-streams", input: { id: "s1", intoId: "s2" } });
    expect(merged.streams).toMatchObject([{ id: "s2", title: "汇报材料", description: null }]);
    expect(merged.notes.filter((row) => row.targetId === "s2").map((row) => row.content).toSorted()).toEqual(["甲", "留着"].toSorted());
    expect(merged.hardLinks).toEqual(before);
    expect(merged.tasks.every((row) => row.streamId === "s2")).toBe(true);
    expect(merged.notes.find((row) => row.id === "n9")?.targetId).toBe("s2");
    // 原来 t4 和 s1 的关联，并入后是任务流和它自己里面的任务，去掉。
    expect(merged.softLinks).toMatchObject([{ id: "l9", fromId: "s2" }]);
    expect(() => run({ name: "merge-streams", input: { id: "s1", intoId: "s1" } })).toThrow("自己");
  });

  it("流-5 单独成一条：连在一起的跟着走，写给任务流的留下；整条都连着时拒绝", () => {
    const split: AnyCommand = { name: "split-stream", input: { id: "s9", taskId: "t3", title: " 彩排 " } };
    expect(() => run(split)).toThrow("请先断开");
    run({ name: "unlink-tasks", input: { fromTaskId: "t1", toTaskId: "t2" } });
    const after = runAndUndo(split);
    expect(after.streams.find((row) => row.id === "s9")).toMatchObject({ title: "彩排", cardId: "c1" });
    expect(after.tasks.filter((row) => row.streamId === "s9").map((row) => row.id)).toEqual(["t2", "t3"]);
    expect(after.softLinks).toEqual(read().softLinks);
    run(split);
    expect(run(split)).toBeNull();
  });

  it("流-2 改名称和说明，清空后变成没有", () => {
    const named = runAndUndo({ name: "update-stream", input: { id: "s2", from: { title: null }, to: { title: "明年计划" } } });
    expect(named.streams.find((row) => row.id === "s2")?.title).toBe("明年计划");
    const cleared = runAndUndo({ name: "update-stream", input: { id: "s1", from: { title: "汇报材料" }, to: { title: " " } } });
    expect(cleared.streams.find((row) => row.id === "s1")?.title).toBeNull();
  });

  it("流-3 可以单独归档和恢复，卡片已归档时要先恢复卡片", () => {
    runAndUndo(archive("stream", "s1"));
    run(archive("stream", "s1"));
    expect(() => run(status("t2", "paused", "done"))).toThrow("请先恢复");
    runAndUndo(archive("stream", "s1", false));
    run(archive("card", "c1"));
    expect(() => run(archive("stream", "s1", false))).toThrow("先恢复卡片");
    expect(() => run(archive("stream", "无"))).toThrow("不在了");
    expect(() => run(archive("card", "无"))).toThrow("不在了");
  });

  it("流-6 没有任务才能删，备注和软关联一起删除", () => {
    expect(() => run({ name: "delete-stream", input: { id: "s2" } })).toThrow("只能归档");
    start(withEmptyCard);
    run({ name: "add-soft-link", input: { id: "l3", fromType: "stream", fromId: "s9", toType: "task", toId: "t4", description: null } });
    const after = runAndUndo({ name: "delete-stream", input: { id: "s9" } });
    expect([after.cards.length, after.streams.length, after.notes.length, after.softLinks.length]).toEqual([2, 2, 2, 2]);
  });

  it("归档-2 归档-3 任务不能归档；归档不改变任务状态和任何关系", () => {
    expect(() => run({ name: "set-archived", input: { type: "task", id: "t1", archived: true } } as unknown as AnyCommand)).toThrow();
    const before = read();
    run(archive("card", "c1"));
    const after = read();
    expect({ ...after, cards: before.cards }).toEqual(before);
    expect(after.cards[0]?.archivedAt).not.toBeNull();
  });
});

describe("标签和筛选", () => {
  const filter = { keyword: "", statuses: [], priorities: [], tagIds: ["g1", "g2"], due: null, archived: false };
  const add = (id: string, name: string, cardId: string | null = null): AnyCommand => ({ name: "create-tag", input: { id, name, color: "amber", cardId } });

  it("标签-1 名称不能重复，不分大小写和多余空格", () => {
    expect(runAndUndo(add("g2", "Side Project")).tags).toHaveLength(2);
    run(add("g2", "Side Project"));
    expect(run(add("g2", "Side Project"))).toBeNull();
    expect(() => run(add("g3", " side   project "))).toThrow("已经有标签");
  });

  it("标签-2 改名、换色后所有卡片一起变", () => {
    const change = { from: { name: "工作", color: "indigo" }, to: { name: "办公", color: "pine" } } as const;
    const after = runAndUndo({ name: "update-tag", input: { id: "g1", ...change } });
    expect(after.tags[0]).toMatchObject({ name: "办公", color: "pine" });
    expect(after.cardTags).toEqual(read().cardTags);
    run(add("g2", "生活"));
    expect(() => run({ name: "update-tag", input: { id: "g2", from: { name: "生活" }, to: { name: "工作 " } } })).toThrow("已经有标签");
  });

  it("标签-3 合并后卡片和保存的筛选都改用留下的，不重复", () => {
    run(add("g2", "办公", "c1"));
    run({ name: "save-filter", input: { id: "f1", name: "工作的", filter } });
    const merged = runAndUndo({ name: "merge-tags", input: { id: "g2", intoId: "g1" } });
    expect(merged.cardTags).toMatchObject([{ tagId: "g1" }]);
    expect(merged.savedFilters[0]?.filter.tagIds).toEqual(["g1"]);
    run({ name: "tag-card", input: { cardId: "c1", tagId: "g1", on: false } });
    expect(runAndUndo({ name: "merge-tags", input: { id: "g2", intoId: "g1" } }).cardTags).toMatchObject([{ tagId: "g1" }]);
    expect(() => run({ name: "merge-tags", input: { id: "g1", intoId: "g1" } })).toThrow("自己");
  });

  it("标签-4 删除只从卡片上取下，保存的筛选不会悄悄放宽", () => {
    run({ name: "save-filter", input: { id: "f1", name: "工作的", filter } });
    const after = runAndUndo({ name: "delete-tag", input: { id: "g1" } });
    expect([after.cards.length, after.cardTags.length]).toEqual([1, 0]);
    expect(after.savedFilters[0]?.filter.tagIds).toEqual(["g1", "g2"]);
    expect(run({ name: "delete-tag", input: { id: "无" } })).toBeNull();
  });

  it("保存、改名、删除筛选", () => {
    const save: AnyCommand = { name: "save-filter", input: { id: "f1", name: " 常看 ", filter } };
    expect(runAndUndo(save).savedFilters).toMatchObject([{ name: "常看", filter }]);
    run(save);
    expect(run(save)).toBeNull();
    expect(runAndUndo({ name: "rename-filter", input: { id: "f1", from: "常看", to: "每天看" } }).savedFilters[0]?.name).toBe("每天看");
    expect(runAndUndo({ name: "delete-filter", input: { id: "f1" } }).savedFilters).toEqual([]);
    expect(() => run({ name: "rename-filter", input: { id: "无", from: "a", to: "b" } })).toThrow("不在了");
  });
});
