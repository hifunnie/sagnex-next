import { type AnyCommand, commandInputs, workspaceSchema } from "@sagnex/domain";
import { describe, expect, it } from "vitest";
import { startCommands } from "./testing.ts";

const rename = (from: string | null, to: string): AnyCommand => ({ name: "update-stream", input: { id: "s2", from: { title: from }, to: { title: to } } });
const task = (id: string): AnyCommand => ({
  name: "create-task",
  input: { id, title: id, description: null, priority: "normal", dueAt: null, status: "todo", place: { kind: "after", taskId: "t4" } },
});

/** 每次结果都一样的随机数，出错时能重现。 */
function dice(seed: number) {
  let state = seed;
  return <T>(items: readonly T[]): T => {
    state = (state * 48_271) % 2_147_483_647;
    return items[state % items.length]!;
  };
}

function randomCommand(pick: ReturnType<typeof dice>, step: number): AnyCommand {
  const tasks = ["t1", "t2", "t3", "t4", ...Array.from({ length: step }, (_, n) => `r${n}`)];
  const statuses = ["todo", "in_progress", "paused", "done"] as const;
  const any = () => pick([["card", "c1"], ["stream", "s1"], ["stream", "s2"], ["task", pick(tasks)]] as const);
  const [[fromType, fromId], [toType, toId], [targetType, targetId]] = [any(), any(), any()];
  return pick<AnyCommand>([
    { name: "create-task", input: { id: `r${step}`, title: "随机", description: null, priority: "low", dueAt: null, status: "in_progress", place: pick([{ kind: "in-stream", streamId: pick(["s1", "s2"]) }, { kind: "after", taskId: pick(tasks) }] as const) } },
    { name: "delete-task", input: { id: pick(tasks), rest: pick(["join", "cut"] as const) } },
    { name: "link-tasks", input: { fromTaskId: pick(tasks), toTaskId: pick(tasks) } },
    { name: "link-tasks", input: { fromTaskId: pick(tasks), toTaskId: pick(tasks) } },
    { name: "attach-stream", input: { taskId: pick(tasks), streamId: pick(["s1", "s2", `s-${step - 1}`]) } },
    { name: "unlink-tasks", input: { fromTaskId: pick(tasks), toTaskId: pick(tasks) } },
    { name: "create-stream", input: { id: `s-${step}`, cardId: "c1", title: "随机", description: null, tasks: [] } },
    { name: "merge-streams", input: { id: pick(["s1", `s-${step - 1}`]), intoId: "s2" } },
    { name: "split-stream", input: { id: `p-${step}`, taskId: pick(tasks), title: "随机" } },
    { name: "move-task", input: { id: pick(tasks), streamId: pick(["s1", "s2"]), emptied: pick(["keep", "delete"] as const) } },
    { name: "update-link", input: { fromTaskId: pick(tasks), toTaskId: pick(tasks), from: null, to: "随机" } },
    { name: "set-task-status", input: { id: pick(tasks), from: pick(statuses), to: pick(statuses) } },
    { name: "add-soft-link", input: { id: `l-${step}`, fromType, fromId, toType, toId, description: null } },
    { name: "add-note", input: { id: `n-${step}`, targetType, targetId, content: "随机" } },
    { name: "pause-card", input: { id: "c1", desc: null } },
    { name: "resume-card", input: { id: "c1" } },
    { name: "set-archived", input: { type: "stream", id: pick(["s1", "s2"]), archived: pick([true, false]) } },
  ]);
}

describe("撤销和保护", () => {
  // 一共 60 轮，分成四份，每份都不会太久。
  it.each([1, 16, 31, 46])("撤销-1 总-3 随意操作很多步后，一步步撤销能回到原样（第 %i 轮起）", (first) => {
    let done = 0;
    for (let seed = first; seed < first + 15; seed += 1) {
      const { run, read, undo } = startCommands();
      const pick = dice(seed);
      const states: { id: string; before: ReturnType<typeof read> }[] = [];
      for (let step = 0; step < 40; step += 1) {
        const before = read();
        try {
          const id = run(randomCommand(pick, step));
          if (id) states.push({ id, before });
        } catch (error) {
          // 不符合规则会被拒绝，这时数据不变。其他错误说明程序有问题。
          expect((error as Error).name, String(error)).toBe("Refusal");
          expect(read()).toEqual(before);
        }
      }
      done += states.length;
      for (const { id, before } of states.toReversed()) {
        undo(id);
        expect(read()).toEqual(before);
      }
    }
    expect(done).toBeGreaterThan(100);
  });

  it("撤销-2 同一处之后又改过，就不能撤销，并说明原因", () => {
    const { run, read, undo } = startCommands();
    const first = run(rename(null, "甲"));
    run(rename("甲", "乙"));
    const added = run(task("t9"));
    run({ name: "add-note", input: { id: "n9", targetType: "task", targetId: "t9", content: "写在新任务上" } });
    const before = read();
    expect(() => undo(first)).toThrow("同一处之后又改过");
    expect(() => undo(added)).toThrow("别的内容用到了它");
    expect(() => undo("无")).toThrow("已经不能撤销");
    expect(read()).toEqual(before);
  });

  it("撤销-2 改过又改回原样，也算之后改过", () => {
    const { run, undo } = startCommands();
    const first = run(rename(null, "甲"));
    run(rename("甲", "乙"));
    run(rename("乙", "甲"));
    expect(() => undo(first)).toThrow("同一处之后又改过");
  });

  it("撤销-3 只保留最近 100 步，每一步只能撤销一次", () => {
    const { run, read, undo } = startCommands();
    const ids = Array.from({ length: 101 }, (_, step) => run(rename(step === 0 ? null : String(step - 1), String(step))));
    for (const id of ids.slice(1).toReversed()) undo(id);
    expect(read().streams.find((row) => row.id === "s2")?.title).toBe("0");
    expect(() => undo(ids[0]!)).toThrow("已经不能撤销");
    expect(() => undo(ids[1]!)).toThrow("已经不能撤销");
  });

  it("补-1 不指定哪一步时，从最近的一步往回撤", () => {
    const { run, read, forget } = startCommands();
    const before = read();
    const back = () => run({ name: "undo", input: { id: null } });
    run(rename(null, "甲"));
    run(rename("甲", "乙"));
    back();
    expect(read().streams.find((row) => row.id === "s2")?.title).toBe("甲");
    back();
    expect(read()).toEqual(before);
    expect(back).toThrow("没有可以撤销");
    run(rename(null, "甲"));
    forget();
    expect(back).toThrow("没有可以撤销");
  });

  it("补-1 撤销不了的一步说明原因后跳过，接着撤销更早的", () => {
    const { run, read, undo } = startCommands();
    const before = read();
    run(rename(null, "甲"));
    const first = run({ name: "add-note", input: { id: "n8", targetType: "stream", targetId: "s2", content: "先写的" } });
    run({ name: "update-note", input: { id: "n8", from: "先写的", to: "改过" } });
    expect(() => undo(first)).toThrow("又改过");
    run({ name: "undo", input: { id: null } });
    run({ name: "undo", input: { id: null } });
    run({ name: "undo", input: { id: null } });
    expect(read()).toEqual(before);
  });

  it("改设置也能撤销", () => {
    const { run, undo } = startCommands();
    const first = run({ name: "change-settings", input: { dueDays: 30 } });
    expect(run({ name: "change-settings", input: { dueDays: 30 } })).toBeNull();
    const second = run({ name: "change-settings", input: { dueDays: 7 } });
    expect(() => undo(first)).toThrow("又改过");
    undo(second);
    undo(first);
    expect(() => run({ name: "change-settings", input: { dueDays: 5 as 7 } })).toThrow();
  });

  it("总-2 能算出来的不另外保存；只有任务有截止日期和状态", () => {
    const columns = Object.fromEntries(Object.entries(workspaceSchema.shape).map(([name, rows]) => [name, Object.keys(rows.element.shape)]));
    const having = (field: string) => Object.keys(columns).filter((name) => columns[name]!.includes(field));
    expect(["status", "priority", "dueAt"].map(having)).toEqual([["tasks"], ["tasks"], ["tasks"]]);
    expect(["cardId", "progress", "cardIdAtTime", "cardIdAtWrite", "normalizedKey"].map(having)).toEqual([["streams", "cardTags"], [], [], [], []]);
    expect(Object.keys(commandInputs["update-card"].shape.to.shape)).toEqual(["title", "description"]);
  });
});
