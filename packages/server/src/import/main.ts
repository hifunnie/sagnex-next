import { writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { DATA_FOLDER } from "../data-folder.ts";
import { openStorage } from "../storage/database.ts";
import { importTaskflow, type ImportResult } from "./import-taskflow.ts";

const NAMES: Readonly<Record<string, string>> = {
  cards: "卡片",
  streams: "任务流",
  tasks: "任务",
  status_events: "状态记录",
  hard_links: "硬连接",
  soft_links: "软关联",
  notes: "备注",
  tags: "标签",
  card_tags: "卡片上的标签",
  saved_filters: "保存的筛选",
};

function describe({ report, moves }: ImportResult): string {
  return [
    "# 导入核对表",
    "",
    `导入时间：${new Date().toLocaleString("zh-CN")}`,
    "",
    "| 内容 | 现在这版 | 新版 | 逐项比对 |",
    "|---|---|---|---|",
    ...report.tables.map(({ table, before, after, values }) => `| ${NAMES[table] ?? table} | ${before} | ${after} | ${values} 项一致 |`),
    "",
    "| 卡片 | 原截止日期 | 去了哪里 |",
    "|---|---|---|",
    ...moves.map(({ card, due, task }) => `| ${card} | ${due} | ${task ? `移到任务“${task}”` : "写进卡片说明"} |`),
    "",
    `另有 ${report.dropped} 项不再保存，逐项确认过都能算出同样的结果。`,
    "",
  ].join("\n");
}

function run(): void {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { replace: { type: "boolean" } } });
  const [file] = positionals;
  if (!file) throw new Error("用法：npm run import -- 数据文件.sqlite [--replace]");
  const storage = openStorage(DATA_FOLDER);
  try {
    const result = importTaskflow(storage, path.resolve(process.env["INIT_CWD"] ?? ".", file), values.replace);
    const text = describe(result);
    writeFileSync(path.join(DATA_FOLDER, "导入核对表.md"), text, { mode: 0o600 });
    if (result.backup) console.log(`原来的数据已备份到 ${result.backup}`);
    console.log(text);
  } finally {
    storage.db.close();
  }
}

try {
  run();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
