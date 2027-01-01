import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { homeOf } from "../sagnex.ts";
import { launcherText, readLauncher } from "./launcher.ts";

const RUNNABLE = 0o755;
const LOCAL = "local";

function stop(reason: string): never {
  console.error(reason);
  process.exit(1);
}

if (process.platform === "win32") stop("sagnex-mcp 命令还不支持 Windows。");

const folder = path.join(homedir(), ".local/bin");
const file = path.join(folder, "sagnex-mcp");
const before = existsSync(file) ? readLauncher(readFileSync(file, "utf8")) : { own: true };
if (!before.own) stop(`${file} 是别的程序，没有覆盖。请先看看它是什么，移走后再运行一次。`);

const given = process.argv[2];
const url = given === LOCAL ? undefined : (given ?? before.url);
let home = "";
try {
  ({ home } = homeOf({ SAGNEX_URL: url }));
} catch {
  stop(`地址写得不对（${url ?? ""}）。要以 https:// 开头，只写到域名，例如 https://plan.example.ts.net；连本机写 ${LOCAL}。`);
}

const program = fileURLToPath(new URL("../main.ts", import.meta.url));
mkdirSync(folder, { recursive: true });
writeFileSync(file, launcherText({ node: process.execPath, program, url: url && home }));
chmodSync(file, RUNNABLE);

console.log(`sagnex-mcp 命令写好了：${file}
连哪里：${home}`);
if (!(process.env["PATH"] ?? "").split(path.delimiter).includes(folder)) {
  console.log(`还差一步：PATH 里没有 ${folder}，agent 会找不到这个命令。请加进去，再重新打开终端和 agent。`);
}
