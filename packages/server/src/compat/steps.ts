import type { DatabaseSync } from "node:sqlite";
import { type CommandName, commandInputs, Refusal } from "@sagnex/domain";
import type { createCommands } from "../commands/index.ts";
import { readWorkspace } from "../storage/workspace-store.ts";
import type { Dice } from "./dice.ts";
import { GROUPS, RECIPES } from "./recipes.ts";

type Execute = ReturnType<typeof createCommands>["execute"];

function choose(dice: Dice): CommandName {
  let left = dice.below(GROUPS.reduce((sum, { percent }) => sum + percent, 0));
  const group = GROUPS.find(({ percent }) => (left -= percent) < 0);
  return dice.pick(group?.names ?? []) ?? "create-card";
}

/** 旧版没有单独新建任务流，任务流是随第一个任务一起建的（1.7.1 和更早）。 */
function asKnown(name: CommandName, input: object): [CommandName, unknown] {
  if (name !== "create-stream" || name in commandInputs) return [name, input];
  const { cardId } = input as { cardId: string };
  return ["create-task", { ...input, priority: "normal", dueAt: null, status: "todo", place: { kind: "new-stream", cardId } }];
}

export interface Step {
  name: CommandName;
  /** 撤销用的编号，没有变化时为 null */
  undo: string | null;
}

/** 随机做一种操作。做不了、不合规则、或这一版没有这种写法时为 null；别的错误照样抛出。 */
export function takeStep(db: DatabaseSync, execute: Execute, dice: Dice): Step | null {
  const wanted = choose(dice);
  const made = RECIPES[wanted](readWorkspace(db), dice);
  if (!made) return null;
  const [name, input] = asKnown(wanted, made);
  if (!(name in commandInputs) || !commandInputs[name].safeParse(input).success) return null;
  try {
    return { name, undo: execute(name, input) };
  } catch (error) {
    if (error instanceof Refusal) return null;
    throw error;
  }
}
