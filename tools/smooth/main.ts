import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { chromium, type Page } from "@playwright/test";
import { findProblems } from "../../packages/domain/src/index.ts";
import { openStorage } from "../../packages/server/src/storage/database.ts";
import { replaceWorkspace } from "../../packages/server/src/storage/workspace-store.ts";
import { demoWorkspace } from "../demo/seed.ts";
import { many } from "./many.ts";

/**
 * 测流畅度：在自己的临时数据上，把处理器放慢几倍，量每个动作
 * 从按下到画面变化要多久，以及之后最长的一帧。用法：npm run smooth
 */
const PORT = 4336;
const URL = `http://127.0.0.1:${PORT}`;
const SLOWER = 4;
/** 动作之后再看这么久，动画都在里面。 */
const WATCH_MS = 700;
const SIZES = [1, 15];

type Act = (page: Page) => Promise<unknown>;
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).first();
const nav = (page: Page, name: string) => page.getByRole("navigation").getByRole("button", { name, exact: true });
const at = (address: string): Act => async (page) => {
  await page.goto(URL + address);
  await page.waitForLoadState("networkidle").catch(() => undefined);
};

/** 名称、先打开哪里、要量的动作。 */
const ACTIONS: [string, Act, Act][] = [
  ["聚焦 → 全部", at("/"), (page) => nav(page, "全部").click()],
  ["全部 → 聚焦", at("/all"), (page) => nav(page, "聚焦").click()],
  ["聚焦 → 过去", at("/"), (page) => nav(page, "过去").click()],
  ["卡片 → 关系图", at("/all"), (page) => button(page, "关系图").click()],
  ["打开大卡片", at("/all"), (page) => button(page, "公司网站改版").click()],
  ["打开任务抽屉", at("/cards/big"), (page) => page.getByRole("main").getByRole("button", { name: "首页：修问题", exact: true }).click()],
  ["打开搜索", at("/all"), (page) => page.keyboard.press("Control+k")],
  ["搜索里打字", async (page) => { await at("/all")(page); await page.keyboard.press("Control+k"); }, (page) => page.keyboard.type("开发", { delay: 60 })],
  ["查找框打字", async (page) => { await at("/all")(page); await page.getByRole("search").getByRole("textbox").click(); }, (page) => page.keyboard.type("abc", { delay: 60 })],
  ["打开筛选", at("/all"), (page) => button(page, "筛选").click()],
  ["滚动全部", at("/all"), async (page) => { for (let n = 0; n < 8; n += 1) await page.mouse.wheel(0, 400); }],
  ["别处改了数据", at("/all"), (page) => note(page)],
];

const note = (page: Page) =>
  page.request.post(`${URL}/api/commands/add-note`, { headers: { origin: URL }, data: { id: crypto.randomUUID(), targetType: "card", targetId: "big", content: "测流畅度" } });

/** 在页面里记下每一帧的间隔，和每次按键、点击到画面变化的用时。 */
function watch() {
  const seen = { frame: 0, late: 0, input: 0, busy: 0 };
  let last = performance.now();
  const tick = (now: number) => {
    const gap = now - last;
    last = now;
    seen.frame = Math.max(seen.frame, gap);
    if (gap > 25) seen.late += Math.round(gap / 16.7) - 1;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  new PerformanceObserver((list) => list.getEntries().forEach((row) => (seen.input = Math.max(seen.input, row.duration)))).observe({ type: "event", durationThreshold: 16 } as PerformanceObserverInit);
  new PerformanceObserver((list) => list.getEntries().forEach((row) => (seen.busy += row.duration))).observe({ type: "longtask" });
  Object.assign(window, { seen });
}

type Seen = ReturnType<typeof Object<{ frame: number; late: number; input: number; busy: number }>>;

async function measure(page: Page, [name, prepare, act]: (typeof ACTIONS)[number]) {
  await prepare(page);
  await page.waitForTimeout(300);
  await page.evaluate(watch);
  await page.waitForTimeout(100);
  await page.evaluate(() => Object.assign((window as unknown as { seen: Seen }).seen, { frame: 0, late: 0, input: 0, busy: 0 }));
  await act(page);
  await page.waitForTimeout(WATCH_MS);
  const seen = await page.evaluate(() => (window as unknown as { seen: Seen }).seen);
  return { 动作: name, "按下到变化（毫秒）": Math.round(seen.input), "最长一帧（毫秒）": Math.round(seen.frame), 少画的帧: seen.late, "忙着算（毫秒）": Math.round(seen.busy) };
}

async function run(size: number) {
  const folder = mkdtempSync(path.join(tmpdir(), "sagnex-smooth-"));
  const workspace = many(demoWorkspace(), size);
  const problems = findProblems(workspace);
  if (problems.length > 0) throw new Error(problems.slice(0, 3).join("；"));
  const storage = openStorage(folder);
  replaceWorkspace(storage.db, workspace);
  storage.db.close();
  const program = spawn(process.execPath, ["packages/server/src/main.ts"], { env: { ...process.env, SAGNEX_PORT: String(PORT), SAGNEX_DATA_DIR: folder }, stdio: ["ignore", "pipe", "inherit"] });
  await once(program.stdout, "data");
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    page.setDefaultTimeout(8_000);
    const session = await page.context().newCDPSession(page);
    await session.send("Emulation.setCPUThrottlingRate", { rate: SLOWER });
    const rows = [];
    for (const action of ACTIONS) rows.push(await measure(page, action).catch((error: Error) => ({ 动作: action[0], 没量到: error.message.split("\n")[0] })));
    console.log(`${workspace.cards.length} 张卡片、${workspace.tasks.length} 个任务，处理器放慢 ${SLOWER} 倍`);
    console.table(rows);
  } finally {
    await browser.close();
    program.kill();
    await once(program, "exit");
    rmSync(folder, { recursive: true, force: true });
  }
}

for (const size of process.argv[2] ? [Number(process.argv[2])] : SIZES) await run(size);
