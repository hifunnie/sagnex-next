import { readFileSync } from "node:fs";
import { findProblems, type Workspace } from "@sagnex/domain";
import { type AgentToolName, agentTools } from "@sagnex/domain/agent";
import { sampleWorkspace } from "@sagnex/domain/testing";
import { beforeEach, describe, expect, it } from "vitest";
import { createCommands } from "../commands/index.ts";
import { openStorage } from "../storage/database.ts";
import { readWorkspace, replaceWorkspace } from "../storage/workspace-store.ts";
import { temporaryFolder } from "../testing.ts";
import { createAgentTools } from "./index.ts";

let read: () => Workspace;
let commands: ReturnType<typeof createCommands>;
let runAs: ReturnType<typeof createAgentTools>;
beforeEach(() => {
  const { db } = openStorage(temporaryFolder());
  replaceWorkspace(db, sampleWorkspace());
  commands = createCommands(db);
  runAs = createAgentTools(db, commands);
  read = () => readWorkspace(db);
});

interface Written {
  changed: boolean;
  now: { id: string; streams: { title: string | null; tasks: { id: string; title: string; after: string[] }[] }[] } & Record<string, unknown>;
  reminder: string | null;
}
const run = (tool: AgentToolName, input: unknown = {}, by = "agent 甲") => runAs(by, tool, input).result as Written;
const task = (id: string) => read().tasks.find((row) => row.id === id)!;

/** 执行一次，数据没有问题，撤销一步就和原来一模一样。返回执行后的数据和结果。 */
function runAndUndo(tool: AgentToolName, input: unknown) {
  const before = read();
  const result = run(tool, input);
  const after = read();
  expect(findProblems(after)).toEqual([]);
  expect(after).not.toEqual(before);
  run("undo");
  expect(read()).toEqual(before);
  return { result, after };
}

describe("建计划", () => {
  it("接口-9 接口-19 一次建好卡片、标签、任务流、任务和先后，撤销也是一步", () => {
    const { result, after } = runAndUndo("create_card", {
      title: "搬家",
      tags: ["工作", "家庭"],
      streams: [
        {
          title: "打包",
          tasks: [{ title: "买箱子", key: "box" }, { title: "装书", key: "book" }, { title: "装衣服", key: "cloth", after: ["box"] }, { title: "叫车", after: ["book", "cloth"], dueAt: "2027-01-06", priority: "high" }],
        },
        { title: "退租", tasks: [{ title: "交钥匙", status: "in_progress" }] },
      ],
    });
    const [pack, leave] = result.now.streams;
    const idOf = (title: string) => pack?.tasks.find((row) => row.title === title)?.id;
    expect(pack?.tasks.find((row) => row.title === "装书")?.after).toEqual([idOf("买箱子")]);
    expect(pack?.tasks.find((row) => row.title === "叫车")?.after.toSorted()).toEqual([idOf("装书"), idOf("装衣服")].toSorted());
    expect([pack?.title, leave?.title, leave?.tasks.length]).toEqual(["打包", "退租", 1]);
    expect(result.now["tags"]).toHaveLength(2);
    expect(after.tags.map((tag) => tag.name)).toContain("家庭");
  });

  it("接口-9 没有先后的任务可以放在一条里，也可以在后面汇合；代号写错就拒绝，什么也不留下", () => {
    const plan = (tasks: object[]) => ({ title: "新卡片", streams: [{ title: "汇合", tasks }] });
    const start = [{ title: "甲", key: "a" }, { title: "乙", key: "b", after: [] }];
    const { result } = runAndUndo("create_card", plan([...start, { title: "丙", after: ["a", "b"] }]));
    expect(result.now.streams).toHaveLength(1);
    expect(result.now.streams[0]).toMatchObject({ title: "汇合" });

    const apart = runAndUndo("create_card", plan(start)).result.now.streams;
    expect(apart.map((stream) => stream.tasks.map((row) => row.after))).toEqual([[[], []]]);

    const before = read();
    expect(() => run("create_card", plan([{ title: "甲", after: ["z"] }]))).toThrow("没有代号是“z”");
    expect(() => run("create_card", plan([{ title: "甲", key: "a" }, { title: "乙", key: "a" }]))).toThrow("用了两次");
    expect(read()).toEqual(before);
  });

  it("接口-9 任务流按写的次序显示", () => {
    const names = ["一", "二", "三", "四", "五", "六"];
    const { result } = runAndUndo("create_card", { title: "次序", streams: names.map((title) => ({ title, tasks: [{ title }] })) });
    expect(result.now.streams.map((stream) => stream.title)).toEqual(names);
  });

  it("接口-10 接口-11 在已有卡片里加任务流，往任务流里加任务，在任务前后插入任务", () => {
    expect(runAndUndo("add_tasks", { cardId: "c1", streams: [{ title: "新的", tasks: [{ title: "一" }, { title: "二" }] }] }).result.now.streams).toHaveLength(3);
    const added = runAndUndo("add_to_stream", { streamId: "s2", tasks: [{ title: "一" }, { title: "二" }, { title: "三", after: [] }] }).after;
    expect([added.tasks.filter((row) => row.streamId === "s2").length, added.hardLinks.length]).toEqual([4, 3]);
    const { result, after } = runAndUndo("insert_task", { position: "after", taskId: "t4", title: "写初稿" });
    expect(result.now).toMatchObject({ title: "写初稿", after: ["t4"], card: "年终总结" });
    expect(after.hardLinks).toContainEqual(expect.objectContaining({ fromTaskId: "t4", toTaskId: result.now.id }));
    expect(runAndUndo("insert_task", { position: "before", taskId: "t4", title: "先想想" }).after.tasks).toHaveLength(5);
  });
});

describe("修改", () => {
  it("接口-12 改卡片、任务流和任务，只动写到的几项", () => {
    expect(runAndUndo("update_card", { id: "c1", rev: 1, title: "年度总结" }).result.now).toMatchObject({ title: "年度总结", rev: 2 });
    expect(runAndUndo("update_stream", { id: "s2", rev: 1, title: "目标" }).result.now).toMatchObject({ title: "目标" });
    const { after } = runAndUndo("update_task", { id: "t4", rev: 1, dueAt: "2027-01-06", priority: "high" });
    expect(after.tasks.find((row) => row.id === "t4")).toMatchObject({ title: "列出目标", dueAt: "2027-01-06", priority: "high" });
    expect(() => run("update_card", { id: "c1", rev: 1 })).toThrow("没有写要改什么");
  });

  it("接口-21 看过之后别人改过，就拒绝，不覆盖", () => {
    commands.execute("update-task", { id: "t4", from: { title: "列出目标" }, to: { title: "用户改的" } });
    expect(() => run("update_task", { id: "t4", rev: 1, title: "agent 改的" })).toThrow("又改过了");
    expect(task("t4").title).toBe("用户改的");
  });

  it("接口-13 改状态带原因；前面还有没做完的会提醒，不拦住", () => {
    const paused = runAndUndo("set_task_status", { id: "t4", status: "paused", reason: "等通知" }).result;
    expect(paused).toMatchObject({ now: { status: "paused", reason: "等通知" }, reminder: null });
    expect(run("set_task_status", { id: "t3", status: "done" }).reminder).toContain("制作幻灯片");
    expect(run("set_task_status", { id: "t3", status: "done" }).changed).toBe(false);
  });

  it("接口-14 接口-15 接口-16 备注、先后、关联和标签", () => {
    expect(runAndUndo("add_note", { type: "stream", id: "s2", content: "记一下" }).result.now).toMatchObject({ notes: [{ content: "记一下" }] });
    expect(runAndUndo("link_tasks", { beforeId: "t3", afterId: "t4" }).after.streams).toHaveLength(1);
    const told = runAndUndo("link_tasks", { beforeId: "t1", afterId: "t3", reason: "先有数据" }).result.now as unknown as { streams: { tasks: object[] }[] };
    expect(told.streams[0]?.tasks).toContainEqual(expect.objectContaining({ id: "t3", afterReasons: [{ after: "t1", reason: "先有数据" }] }));
    expect(runAndUndo("unlink_tasks", { beforeId: "t2", afterId: "t3" }).after.streams).toHaveLength(2);
    expect(() => run("unlink_tasks", { beforeId: "t1", afterId: "t3" })).toThrow("没有直接的先后");
    expect(runAndUndo("relate", { a: { type: "card", id: "c1" }, b: { type: "task", id: "t4" }, reason: "一起看" }).after.softLinks).toHaveLength(2);
    expect(runAndUndo("tag_card", { cardId: "c1", tag: "工作", on: false }).after.cardTags).toEqual([]);
    expect(runAndUndo("tag_card", { cardId: "c1", tag: "家庭", on: true }).after.tags).toHaveLength(2);
    expect(() => run("tag_card", { cardId: "c1", tag: "没有的", on: false })).toThrow("没有“没有的”");
  });

  it("接口-23 连接-2 整条接到任务后面；移动时断开了哪些会说明", () => {
    const attached = runAndUndo("attach_stream", { taskId: "t1", streamId: "s2", reason: "先有数据" }).after;
    expect(attached.hardLinks).toContainEqual(expect.objectContaining({ fromTaskId: "t1", toTaskId: "t4", description: "先有数据" }));
    expect(runAndUndo("move_task", { taskId: "t2", streamId: "s2" }).result.reminder).toBe("断开了：收集数据 → 制作幻灯片");
    expect(runAndUndo("link_tasks", { beforeId: "t4", afterId: "t3" }).result.reminder).toBe("断开了：制作幻灯片 → 彩排");
    expect(runAndUndo("link_tasks", { beforeId: "t1", afterId: "t3" }).result.reminder).toBeNull();
  });

  it("接口-23 并入另一条任务流，单独成一条任务流，移到已有的另一条", () => {
    expect(runAndUndo("move_task", { taskId: "t1", streamId: "s2" }).after.tasks.every((row) => row.streamId === "s2")).toBe(true);
    expect(runAndUndo("combine_streams", { streamId: "s2", intoId: "s1" }).after.streams).toHaveLength(1);
    expect(() => run("split_stream", { taskId: "t3", title: "彩排" })).toThrow("请先断开");
    run("unlink_tasks", { beforeId: "t2", afterId: "t3" });
    expect(runAndUndo("split_stream", { taskId: "t3", title: "彩排" }).result.now).toMatchObject({ title: "彩排" });
  });

  it("接口-17 整卡暂停、恢复和归档", () => {
    run("set_task_status", { id: "t4", status: "in_progress" });
    expect(run("pause_card", { cardId: "c1", reason: "出差" }).now["status"]).toBe("paused");
    run("resume_card", { cardId: "c1" });
    expect(task("t4").status).toBe("in_progress");
    expect(runAndUndo("set_archived", { type: "card", id: "c1", archived: true }).result.now["archived"]).toBe(true);
  });
});

describe("边界", () => {
  it("接口-2 不符合规则时说明原因，数据不变", () => {
    const before = read();
    expect(() => run("link_tasks", { beforeId: "t3", afterId: "t1" })).toThrow("绕成一圈");
    expect(() => run("add_note", { type: "task", id: "没有", content: "x" })).toThrow("已经不在了");
    expect(() => run("update_card", { id: "c1", rev: 1, title: " " })).toThrow();
    expect(read()).toEqual(before);
  });

  it("接口-18 接口-20 只撤销自己的，互相不会误撤", () => {
    run("add_note", { type: "card", id: "c1", content: "甲写的" });
    run("add_note", { type: "card", id: "c1", content: "乙写的" }, "agent 乙");
    commands.execute("add-note", { id: "mine", targetType: "card", targetId: "c1", content: "用户写的" });
    const contents = () => read().notes.map((note) => note.content).filter((text) => text.endsWith("写的")).toSorted();

    run("undo");
    expect(contents()).toEqual(["乙写的", "用户写的"]);
    expect(() => run("undo")).toThrow("没有可以撤销的");
    commands.execute("undo", { id: null });
    expect(contents()).toEqual(["乙写的"]);
    expect(() => commands.execute("undo", { id: null })).toThrow("没有可以撤销的");
  });

  it("接口-22 没有永久删除、合并、恢复备份和改设置的工具", () => {
    const names = Object.keys(agentTools);
    expect(names.filter((name) => /delete|remove|merge|restore|backup|settings|import/.test(name))).toEqual([]);
    // 文档里列出的，和真正有的一致。
    const doc = readFileSync(new URL("../../../../docs/05-MCP和skill.md", import.meta.url), "utf8");
    const listed = Array.from(doc.matchAll(/^\| 接口-\d+ \| (`.+?) \|/gm)).flatMap(([, cell]) => Array.from(cell!.matchAll(/`(\w+)`/g), (match) => match[1]));
    expect(listed.toSorted()).toEqual(names.toSorted());
  });
});
