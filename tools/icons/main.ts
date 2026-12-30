import { writeFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";
import { PNGS, PUBLIC, tabIcon } from "./draw.ts";

/** 改了标志的形状或颜色以后，重新画一遍图标文件。用法：npm run icons */
writeFileSync(path.join(PUBLIC, "icon.svg"), tabIcon());
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage();
for (const { file, size, svg } of PNGS) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>body { margin: 0 } svg { display: block }</style>${svg}`);
  await page.screenshot({ path: path.join(PUBLIC, file), omitBackground: true });
}
await browser.close();
