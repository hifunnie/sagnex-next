export interface LauncherOptions {
  /** 用哪个 node，要写完整位置：agent 启动它时，不一定找得到 nvm 装的 */
  node: string;
  /** MCP 小程序的位置 */
  program: string;
  /** 连哪里，不写就是本机 */
  url?: string | undefined;
}

/** 看到这一行，才认定是自己写的文件。 */
const MARK = "# 由 Sagnex 的 npm run connect 写成";
const ADDRESS = "# 连哪里：";

/** sh 的写法：单引号里的内容原样保留，单引号本身要拆开写。 */
const quoted = (text: string) => `'${text.replaceAll("'", `'\\''`)}'`;

/** 接口-24、接口-25：sagnex-mcp 命令的内容。启动时另外设了 SAGNEX_URL 的，以它为准。 */
export const launcherText = ({ node, program, url }: LauncherOptions) =>
  [
    "#!/bin/sh",
    MARK,
    ...(url ? [`${ADDRESS}${url}`, `[ -n "$SAGNEX_URL" ] || export SAGNEX_URL=${quoted(url)}`] : []),
    `exec ${quoted(node)} ${quoted(program)}`,
    "",
  ].join("\n");

/** 读出以前写过的：是不是自己写的，记的是哪里。 */
export function readLauncher(text: string): { own: boolean; url?: string | undefined } {
  const lines = text.split("\n");
  return { own: lines.includes(MARK), url: lines.find((line) => line.startsWith(ADDRESS))?.slice(ADDRESS.length) };
}
