import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { defineConfig } from "@playwright/test";

const PORT = 4330;

/** 测试只用临时数据，不碰正在使用的数据。 */
process.env["SAGNEX_TEST_DATA"] ??= mkdtempSync(path.join(tmpdir(), "sagnex-e2e-"));
const DATA_FOLDER = process.env["SAGNEX_TEST_DATA"];

/** 浏览器测试使用电脑上已安装的 Chrome，单独启动一份程序，不影响正在使用的那份。 */
export default defineConfig({
  testDir: "e2e",
  globalTeardown: "./e2e/teardown.ts",
  fullyParallel: true,
  workers: 4,
  timeout: 15_000,
  expect: { timeout: 3_000 },
  webServer: {
    command: "node packages/server/src/main.ts",
    env: { SAGNEX_PORT: String(PORT), SAGNEX_DATA_DIR: DATA_FOLDER },
    url: `http://127.0.0.1:${PORT}/api/health`,
    reuseExistingServer: false,
  },
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    channel: "chrome",
    actionTimeout: 3_000,
    viewport: { width: 1280, height: 900 },
    locale: "zh-CN",
    screenshot: "only-on-failure",
  },
});
