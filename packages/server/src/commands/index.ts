import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { isDeepStrictEqual } from "node:util";
import { type CheckedInput, type CommandInput, commandInputs, type CommandName, findProblems, Refusal, settingsSchema, type Workspace } from "@sagnex/domain";
import { readSettings, writeSettings } from "../storage/settings-store.ts";
import { inTransaction } from "../storage/transaction.ts";
import { changesBetween, readWorkspace, reversed, writeChanges } from "../storage/workspace-store.ts";
import { addNote } from "./add-note.ts";
import { addSoftLink } from "./add-soft-link.ts";
import { attachStream } from "./attach-stream.ts";
import type { RunCommand } from "./command.ts";
import { createCard } from "./create-card.ts";
import { createStream } from "./create-stream.ts";
import { createTag } from "./create-tag.ts";
import { createTask } from "./create-task.ts";
import { deleteCard } from "./delete-card.ts";
import { deleteFilter } from "./delete-filter.ts";
import { deleteNote } from "./delete-note.ts";
import { deleteSoftLink } from "./delete-soft-link.ts";
import { deleteStream } from "./delete-stream.ts";
import { deleteTag } from "./delete-tag.ts";
import { deleteTask } from "./delete-task.ts";
import { linkTasks } from "./link-tasks.ts";
import { mergeStreams } from "./merge-streams.ts";
import { mergeTags } from "./merge-tags.ts";
import { moveTask } from "./move-task.ts";
import { pauseCard } from "./pause-card.ts";
import { renameFilter } from "./rename-filter.ts";
import { resumeCard } from "./resume-card.ts";
import { saveFilter } from "./save-filter.ts";
import { setArchived } from "./set-archived.ts";
import { setTaskStatus } from "./set-task-status.ts";
import { splitStream } from "./split-stream.ts";
import { tagCard } from "./tag-card.ts";
import { undoProblem } from "./undo-check.ts";
import { type Step, UndoHistory, USER } from "./undo-history.ts";
import { unlinkTasks } from "./unlink-tasks.ts";
import { updateCard } from "./update-card.ts";
import { updateNote } from "./update-note.ts";
import { updateLink } from "./update-link.ts";
import { updateSoftLink } from "./update-soft-link.ts";
import { updateStream } from "./update-stream.ts";
import { updateTag } from "./update-tag.ts";
import { updateTask } from "./update-task.ts";

type WorkspaceCommand = Exclude<CommandName, "undo" | "change-settings">;

/** 全部操作。加一种操作：在 domain/commands 写明内容，加一个文件，再登记到这里。 */
const COMMANDS: { [N in WorkspaceCommand]: RunCommand<N> } = {
  "add-note": addNote,
  "update-note": updateNote,
  "delete-note": deleteNote,
  "create-task": createTask,
  "update-task": updateTask,
  "delete-task": deleteTask,
  "set-task-status": setTaskStatus,
  "link-tasks": linkTasks,
  "attach-stream": attachStream,
  "unlink-tasks": unlinkTasks,
  "update-link": updateLink,
  "move-task": moveTask,
  "add-soft-link": addSoftLink,
  "create-card": createCard,
  "create-stream": createStream,
  "create-tag": createTag,
  "delete-card": deleteCard,
  "delete-stream": deleteStream,
  "delete-filter": deleteFilter,
  "delete-soft-link": deleteSoftLink,
  "delete-tag": deleteTag,
  "merge-streams": mergeStreams,
  "merge-tags": mergeTags,
  "pause-card": pauseCard,
  "rename-filter": renameFilter,
  "resume-card": resumeCard,
  "save-filter": saveFilter,
  "set-archived": setArchived,
  "split-stream": splitStream,
  "tag-card": tagCard,
  "update-card": updateCard,
  "update-soft-link": updateSoftLink,
  "update-stream": updateStream,
  "update-tag": updateTag,
};

export function isCommandName(name: string): name is CommandName {
  return Object.hasOwn(commandInputs, name);
}

/** 撤销这一步用的编号。没有变化时为 null，不用撤销。 */
type UndoId = string | null;

/** 在一份数据上执行一种操作，返回改好的数据，还不写入。 */
export type Apply = <N extends WorkspaceCommand>(workspace: Workspace, name: N, input: CommandInput<N>) => Workspace;

/**
 * 返回执行操作的函数 execute。它先检查内容，再在一次事务里执行，最后返回撤销用的编号。
 * 内容不对抛出 ZodError，不符合规则抛出 Refusal，这时数据都不变。
 */
export function createCommands(db: DatabaseSync) {
  const history = new UndoHistory();

  /** 算出改好的数据，检查没有问题后写入，记成 by 做的一步。 */
  const change = (by: string, compute: (before: Workspace, apply: Apply) => Workspace): UndoId => {
    const before = readWorkspace(db);
    let time = Date.now();
    const after = compute(before, (workspace, name, input) => {
      // 名称和内容来自同一份定义，这里只是告诉类型检查两者配得上。
      const run = COMMANDS[name] as RunCommand<WorkspaceCommand>;
      // 连着做几种时每种晚 1 毫秒，页面才会按做的次序排，不会打乱。
      const context = { now: new Date(time++).toISOString(), newId: randomUUID };
      return run(workspace, commandInputs[name].parse(input), context).workspace;
    });
    const changes = changesBetween(before, after);
    if (changes.length === 0) return null;
    const problems = findProblems(after);
    if (problems.length > 0) throw new Error(`操作会破坏数据：${problems.join("；")}`);
    writeChanges(db, changes);
    return history.add(by, { kind: "workspace", changes });
  };

  const changeSettings = (input: CheckedInput<"change-settings">): UndoId => {
    const before = readSettings(db);
    const after = settingsSchema.parse({ ...before, ...input });
    if (isDeepStrictEqual(before, after)) return null;
    writeSettings(db, after);
    return history.add(USER, { kind: "settings", before, after });
  };

  /** 把一步的变化改回去。同一处之后又改过时拒绝，不覆盖新内容。 */
  const revert = (step: Step): void => {
    if (step.kind === "settings") {
      if (!isDeepStrictEqual(readSettings(db), step.after)) throw new Refusal("设置之后又改过，不能撤销这一步了。");
      writeSettings(db, step.before);
    } else {
      const back = reversed(step.changes);
      const problem = undoProblem(readWorkspace(db), step.changes, back);
      if (problem) throw new Refusal(problem);
      writeChanges(db, back);
    }
  };

  const undo = (by: string, id: string | null): UndoId => {
    const target = id ?? history.latest(by);
    if (target === null) throw new Refusal("没有可以撤销的操作了。");
    const step = history.get(target);
    if (!step) throw new Refusal("这一步已经不能撤销了。");
    try {
      revert(step);
    } catch (error) {
      // 按 Ctrl + Z 时，撤销不了的一步说明原因后跳过，下次接着撤销更早的。
      if (id === null && error instanceof Refusal) history.remove(target);
      throw error;
    }
    history.remove(target);
    return null;
  };

  const execute = (name: CommandName, body: unknown): UndoId =>
    inTransaction(db, () => {
      if (name === "undo") return undo(USER, commandInputs.undo.parse(body).id);
      if (name === "change-settings") return changeSettings(commandInputs["change-settings"].parse(body));
      return change(USER, (workspace, apply) => apply(workspace, name, body as CommandInput<WorkspaceCommand>));
    });

  /** 把几种操作连成一步来做，要么全部成功，要么全部不变（接口-19）。 */
  const compose = (by: string, compute: (before: Workspace, apply: Apply) => Workspace): UndoId => inTransaction(db, () => change(by, compute));
  /** 撤销他自己最近做的一步。 */
  const undoLatest = (by: string): UndoId => inTransaction(db, () => undo(by, null));

  /** 整份数据被替换后，之前的操作都不能再撤销。 */
  return { execute, compose, undoLatest, forget: () => history.clear() };
}
