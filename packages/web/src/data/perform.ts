import type { AnyCommand } from "@sagnex/domain";
import { CommandError, runCommand } from "./workspace";

/** 一次操作的结果，由最外层显示成底部提示。 */
export interface Report {
  text: string;
  problem: boolean;
  /** 提示里的按钮：成功时是撤销，保存失败时是重试 */
  undo: (() => void) | null;
  retry: (() => void) | null;
}

let report: (result: Report) => void = () => undefined;

/** 程序启动时说明结果显示在哪里。 */
export function setReporter(show: typeof report): void {
  report = show;
}

/**
 * 执行操作并提示结果，返回是否成功。done 是成功后的说明，onDone 在成功后执行，重试成功也算。
 * 重试提交的是同一份内容，编号相同，不会写入两次。
 */
export async function perform(command: AnyCommand, done: string, onDone: () => void = () => undefined): Promise<boolean> {
  try {
    const id = await runCommand(command);
    onDone();
    report({ text: done, problem: false, undo: id === null ? null : () => undoStep(id), retry: null });
    return true;
  } catch (error) {
    const known = error instanceof CommandError;
    const retry = known && error.retryable ? () => void perform(command, done, onDone) : null;
    report({ text: known ? error.message : "出错了，请再试一次。", problem: true, undo: null, retry });
    return false;
  }
}

/** 撤销一步。不写是哪一步时，撤销最近的一步。 */
export function undoStep(id: string | null = null): void {
  void perform({ name: "undo", input: { id } }, "已撤销");
}
