import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SETTINGS_TEMPLATE, unitText } from "./unit.ts";

const OWNER_ONLY_FILE = 0o600;

if (process.getuid?.() === 0) {
  console.error("请换成普通账户再运行：Sagnex 不用管理员账户。");
  process.exit(1);
}

const config = process.env["XDG_CONFIG_HOME"] || path.join(homedir(), ".config");
const settings = path.join(config, "sagnex", "settings.env");
const unit = path.join(config, "systemd", "user", "sagnex.service");
const root = fileURLToPath(new URL("../../../..", import.meta.url)).replace(/\/$/, "");

for (const file of [settings, unit]) mkdirSync(path.dirname(file), { recursive: true });
// 写过的设置不覆盖。
if (!existsSync(settings)) writeFileSync(settings, SETTINGS_TEMPLATE, { mode: OWNER_ONLY_FILE });
writeFileSync(unit, unitText({ root, node: process.execPath, settings }));

console.log(`自动启动的设置写好了，还没有启用。

设置写在：${settings}
启用并启动：systemctl --user daemon-reload && systemctl --user enable --now sagnex
没登录也运行：loginctl enable-linger（可能要管理员同意）
看有没有在运行：systemctl --user status sagnex
改了设置以后：systemctl --user restart sagnex
不想用了：systemctl --user disable --now sagnex`);
