import { rmSync } from "node:fs";

/** 测试结束后删掉这次用的临时数据。 */
export default function teardown(): void {
  const folder = process.env["SAGNEX_TEST_DATA"];
  if (folder) rmSync(folder, { recursive: true, force: true });
}
