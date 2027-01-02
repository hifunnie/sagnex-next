import { describe, expect, it } from "vitest";
import designDoc from "../../../../docs/02-界面设计.md?raw";
import tokensCss from "./tokens.css?raw";

const MIN_CONTRAST = 4.5;
const MIN_FONT = 12;

const sheets = import.meta.glob<string>("../**/*.css", { query: "?raw", import: "default", eager: true });
/** 按状态搭配好、给里面的零件用的颜色，例如 --st-ink、--card-hair。 */
const pairings = `${sheets["./status.css"]}${sheets["../ui/Card.module.css"]}`;
const paired = new Set(Array.from(pairings.matchAll(/(--(?:st|card)-\w+):/g), (m) => m[1] ?? ""));
const tokens = new Map(Array.from(tokensCss.matchAll(/(--[\w-]+):\s*([^;]+);/g), (m) => [m[1] ?? "", m[2] ?? ""]));

function luminance(hex: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((at) => {
    const channel = parseInt(hex.slice(at, at + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [light = 0, dark = 0] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

/** 渐变底色里的每一种颜色都要看得清。 */
const colorsOf = (name: string) => tokens.get(name)?.match(/#[0-9A-F]{6}/gi) ?? [];

const CARD_BGS = ["--card-doing-bg", "--card-paused-bg", "--card-todo-bg", "--card-done-bg", "--card-archived-bg"];
const pairs = [
  ...[...tokens.keys()].filter((name) => name.endsWith("-ink")).map((ink) => [ink, ink.replace(/-ink$/, "-soft")]),
  ...["--text-main", "--text-soft", "--text-faint"].flatMap((ink) =>
    ["--bg-page", "--bg-surface", "--bg-subtle", "--bg-sunken", "--bg-floating", "--bg-hover", ...CARD_BGS].map((bg) => [ink, bg]),
  ),
  ...["--accent-deep", "--danger", "--paused-ink"].flatMap((ink) => ["--bg-surface", "--bg-floating", ...CARD_BGS].map((bg) => [ink, bg])),
  ["--text-about", "--bg-surface"],
  ["--text-about-paused", "--task-paused-bg"],
  ["--text-about-paused", "--node-paused-bg"],
  ["--text-about-doing", "--node-doing-bg"],
  ["--text-about-done", "--node-done-bg"],
  ...["doing", "paused", "done"].flatMap((status) => ["--text-main", "--text-faint", "--danger", "--paused-ink", `--${status}-ink`].map((ink) => [ink, `--node-${status}-bg`])),
  ["--accent-deep", "--bg-head"],
  ["--accent-deep", "--accent-soft"],
  ["--danger", "--danger-soft"],
  ["--text-on-fill", "--accent"],
  ["--text-on-fill", "--accent-deep"],
  ["--text-on-fill", "--danger"],
  ["--text-on-fill", "--bg-inverse"],
  ["--text-inverse-accent", "--bg-inverse"],
];

describe("总控", () => {
  it("样-1 文档里的每个色值都在总控里", () => {
    const wanted = new Set((designDoc.split("## 三、")[0] ?? "").match(/#[0-9A-F]{6}/g));
    const known = new Set(tokensCss.match(/#[0-9A-F]{6}/g));
    expect(wanted.size).toBeGreaterThan(40);
    expect([...wanted].filter((color) => !known.has(color))).toEqual([]);
  });

  it.each(Object.entries(sheets))("样-1 %s 用到的名称都有定义", (_, css) => {
    const own = new Set(Array.from(css.matchAll(/(--[\w-]+):/g), (m) => m[1]));
    const used = Array.from(css.matchAll(/var\((--[\w-]+)/g), (m) => m[1] ?? "");
    // 名称以 --at- 开头的由程序写入，例如浮层的位置。
    expect(used.filter((name) => !tokens.has(name) && !own.has(name) && !paired.has(name) && !name.startsWith("--at-"))).toEqual([]);
  });

  it("样-6 正文 14，最小 12", () => {
    const sizes = [...tokens].filter(([name]) => name.startsWith("--size-")).map(([, value]) => parseInt(value));
    expect(tokens.get("--size-body")).toBe("14px");
    expect(Math.min(...sizes)).toBe(MIN_FONT);
  });

  it.each(pairs)("样-6 %s 放在 %s 上看得清", (ink = "", bg = "") => {
    expect(colorsOf(bg).length).toBeGreaterThan(0);
    for (const color of colorsOf(bg)) expect(contrast(colorsOf(ink)[0] ?? "", color)).toBeGreaterThanOrEqual(MIN_CONTRAST);
  });

  it("通-1 动画时间：鼠标经过 0.15、浮层 0.16、抽屉 0.24、字幕 0.3 秒", () => {
    expect(["hover", "floating", "drawer", "roll"].map((name) => tokens.get(`--speed-${name}`))).toEqual(["0.15s", "0.16s", "0.24s", "0.3s"]);
  });
});
