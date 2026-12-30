import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { onTestFinished } from "vitest";
import { Logs } from "./logs/logs.ts";

export const testLogs = (dataFolder = temporaryFolder()) => new Logs({ dataFolder, version: "1.0.0" });

/** 测试用的临时文件夹，测试结束后自动删除。 */
export function temporaryFolder(): string {
  const folder = mkdtempSync(path.join(tmpdir(), "sagnex-test-"));
  onTestFinished(() => rmSync(folder, { recursive: true, force: true }));
  return folder;
}
