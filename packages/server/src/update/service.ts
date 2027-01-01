import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { run } from "./run.ts";

const DEFAULT_PORT = 4320;

/** 从哪里打开、数据在哪里。 */
export interface Place {
  port: number;
  data: string;
}

export const placeOf = (root: string, settings: Partial<Record<string, string>>): Place => ({
  port: Number(settings["SAGNEX_PORT"]) || DEFAULT_PORT,
  data: path.resolve(root, settings["SAGNEX_DATA_DIR"] ?? "data"),
});

/** 设置文件里写了的，样子见 autostart/unit.ts。 */
function settingsIn(file: string): Record<string, string> {
  if (!existsSync(file)) return {};
  const rows = Array.from(readFileSync(file, "utf8").matchAll(/^\s*(\w+)=(.*)$/gm), ([, name = "", value = ""]) => [name, value.trim().replace(/^(["'])(.*)\1$/, "$2")] as const);
  return Object.fromEntries(rows);
}

function stateOf(): Map<string, string> {
  const { stdout } = spawnSync("systemctl", ["--user", "show", "sagnex", "-p", "WorkingDirectory,ActiveState"], { encoding: "utf8" });
  return new Map((stdout ?? "").split("\n").map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1)]));
}

export interface Service extends Place {
  stop: () => void;
  start: () => void;
  hasFailed: () => boolean;
}

/** 按“部署-19”设成自动启动的。别的文件夹里的那一份不算。 */
function serviceOf(root: string): Service | null {
  if (process.platform !== "linux") return null;
  const folder = stateOf().get("WorkingDirectory");
  if (!folder || !existsSync(folder) || realpathSync(folder) !== realpathSync(root)) return null;
  const config = process.env["XDG_CONFIG_HOME"] || path.join(homedir(), ".config");
  return {
    ...placeOf(root, settingsIn(path.join(config, "sagnex", "settings.env"))),
    stop: () => void run(root, "停止 Sagnex", "systemctl", ["--user", "stop", "sagnex"]),
    start: () => {
      // 之前启动失败太多次时，不清掉记录就不让再启动。
      spawnSync("systemctl", ["--user", "reset-failed", "sagnex"]);
      run(root, "启动 Sagnex", "systemctl", ["--user", "start", "sagnex"]);
    },
    hasFailed: () => stateOf().get("ActiveState") === "failed",
  };
}

/** 现在开着的才由更新来停止和启动，用户自己停掉的不动。wasOn：上次更新断掉时停下的。 */
export function runningService(root: string, wasOn = false): Service | null {
  const service = serviceOf(root);
  return service && (wasOn || stateOf().get("ActiveState") !== "inactive") ? service : null;
}
