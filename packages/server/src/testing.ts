import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { onTestFinished } from "vitest";

/** 测试用的临时文件夹，测试结束后自动删除。 */
export function temporaryFolder(): string {
  const folder = mkdtempSync(path.join(tmpdir(), "sagnex-test-"));
  onTestFinished(() => rmSync(folder, { recursive: true, force: true }));
  return folder;
}
