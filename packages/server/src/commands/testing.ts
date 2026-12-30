import { DatabaseSync } from "node:sqlite";
import { type AnyCommand, findProblems, type Workspace } from "@sagnex/domain";
import { sampleWorkspace } from "@sagnex/domain/testing";
import { expect } from "vitest";
import { MIGRATIONS } from "../storage/migrations.ts";
import { readWorkspace, replaceWorkspace } from "../storage/workspace-store.ts";
import { createCommands } from "./index.ts";

/** 用一份样例数据测试操作。change 可以先改样例。 */
export function startCommands(change: (ws: Workspace) => void = () => undefined) {
  const workspace = sampleWorkspace();
  change(workspace);
  const db = new DatabaseSync(":memory:", { enableForeignKeyConstraints: true });
  for (const { up } of MIGRATIONS) up(db);
  replaceWorkspace(db, workspace);
  const { execute, forget } = createCommands(db);
  const run = ({ name, input }: AnyCommand) => execute(name, input);
  const read = () => readWorkspace(db);

  const undo = (id: string | null) => run({ name: "undo", input: { id: id ?? "没有这一步" } });

  /** 执行后数据没有问题，撤销后和原来一模一样。返回执行后的数据。 */
  const runAndUndo = (command: AnyCommand): Workspace => {
    const before = read();
    const id = run(command);
    const after = read();
    expect(findProblems(after)).toEqual([]);
    expect(after).not.toEqual(before);
    undo(id);
    expect(read()).toEqual(before);
    return after;
  };
  return { run, read, undo, forget, runAndUndo };
}
