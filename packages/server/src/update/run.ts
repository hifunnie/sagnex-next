import { spawnSync } from "node:child_process";

/** 更新做不下去的原因，直接给用户看。 */
export class UpdateProblem extends Error {}

const TOLD_LINES = 15;
/** 输出很长，只留最后几行，原因通常在那里。 */
export const lastLines = (text: string) => text.trim().split("\n").slice(-TOLD_LINES).join("\n");

/** 运行一个程序，返回它的输出。没成功时说明原因。 */
export function run(root: string, what: string, command: string, args: readonly string[]): string {
  const { status, stdout, stderr, error } = spawnSync(command, args, { cwd: root, encoding: "utf8", maxBuffer: Infinity, windowsHide: true });
  if (status === 0) return stdout.trim();
  throw new UpdateProblem(`${what}没有成功。\n${error ? error.message : lastLines(`${stdout}\n${stderr}`)}`);
}

export const git = (root: string, what: string, ...args: string[]) => run(root, what, "git", args);

/** npm 自己也是 Node 程序，直接用 Node 运行，三个系统的写法才一样。 */
export function npm(root: string, what: string, ...args: string[]): string {
  const cli = process.env["npm_execpath"];
  if (!cli) throw new UpdateProblem("请用 npm run update 来运行。");
  return run(root, what, process.execPath, [cli, ...args]);
}
