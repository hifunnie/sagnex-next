import { findProblems, Refusal, savedSettingsSchema, type Settings, type Workspace, workspaceSchema } from "@sagnex/domain";
import { z } from "zod";
import { checksumOf } from "./checksum.ts";

const FORMAT = "sagnex-backup";
/**
 * 备份内容的写法改变时加一，并在 readBackup 里保留读旧版的办法。
 * 第 2 版：写法和第 1 版一样，只是一条任务流里的任务可以没有先后，旧版程序不认。
 */
const VERSION = 2;

const headSchema = z.object({ format: z.literal(FORMAT), version: z.int() });
const fileSchema = headSchema.extend({
  exportedAt: z.iso.datetime(),
  checksum: z.string(),
  workspace: workspaceSchema,
  settings: savedSettingsSchema,
});

/** 导出成一个文件：全部数据、设置，以及检查文件是否损坏用的校验码。 */
export function makeBackup(workspace: Workspace, settings: Settings, exportedAt: string): string {
  const content = { format: FORMAT, version: VERSION, exportedAt, workspace, settings };
  return JSON.stringify({ ...content, checksum: checksumOf(content) });
}

export interface BackupContent {
  exportedAt: string;
  workspace: Workspace;
  settings: Settings;
}

/** 读取备份文件。损坏或内容对不上时拒绝，不会返回一半数据。 */
export function readBackup(text: string): BackupContent {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Refusal("这不是有效的 JSON 文件。");
  }
  const head = headSchema.safeParse(raw);
  if (!head.success) throw new Refusal("这不是 Sagnex 的备份文件。");
  if (head.data.version > VERSION) throw new Refusal("这份备份来自更新的版本，请先更新程序再恢复。");
  const parsed = fileSchema.safeParse(raw);
  if (!parsed.success) throw new Refusal("备份文件的内容不完整或格式不对。");
  if (checksumOf(raw as object) !== parsed.data.checksum) throw new Refusal("校验码不一致，文件可能损坏或被改过。");
  const { exportedAt, workspace, settings } = parsed.data;
  const problems = findProblems(workspace);
  if (problems.length > 0) throw new Refusal(`数据前后对不上：\n${problems.join("\n")}`);
  return { exportedAt, workspace, settings };
}
