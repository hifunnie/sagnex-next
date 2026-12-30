import { readFileSync } from "node:fs";
import path from "node:path";
import { BARE_SCALE, BRAND_SIZE, FRAME, FRAME_LINE, LEAF, VEINS } from "../../packages/web/src/ui/brand-shape.ts";

export const PUBLIC = path.resolve(import.meta.dirname, "../../packages/web/public");
const tokens = readFileSync(path.resolve(PUBLIC, "../src/design/tokens.css"), "utf8");
/** 外观总控里的颜色。 */
export function tokenOf(name: string): string {
  const value = new RegExp(`${name}:\\s*(#[0-9A-F]{6});`, "i").exec(tokens)?.[1];
  if (!value) throw new Error(`tokens.css 里没有 ${name}`);
  return value;
}

const box = `width="${BRAND_SIZE}" height="${BRAND_SIZE}"`;
const mask = (veins: (typeof VEINS)["full"]) =>
  `<mask id="v" maskUnits="userSpaceOnUse" x="0" y="0" ${box}><rect ${box} fill="white"/>${veins.map(({ d, width }) => `<path d="${d}" stroke="black" stroke-width="${width}" stroke-linecap="round" fill="none"/>`).join("")}</mask>`;
const picture = (inside: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${BRAND_SIZE} ${BRAND_SIZE}">${inside}</svg>\n`;
const leaf = `<path class="leaf" d="${LEAF}" fill="${tokenOf("--accent")}" mask="url(#v)"/>`;

/** 浏览器标签：纯叶子，标签栏是深色时用浅一点的绿（补-11）。 */
export const tabIcon = () =>
  picture(`<style>@media (prefers-color-scheme: dark) { .leaf { fill: ${tokenOf("--accent-inverse")} } }</style>${mask(VEINS.small)}<g transform="${BARE_SCALE}">${leaf}</g>`);

const attributes = Object.entries(FRAME).map(([name, value]) => `${name}="${value}"`).join(" ");
const framed = picture(`${mask(VEINS.full)}<rect ${attributes} fill="${tokenOf("--accent-soft")}" stroke="${tokenOf("--accent-line")}" stroke-width="${FRAME_LINE}"/>${leaf}`);
/** 手机自己会裁成圆角或圆形，所以铺满，不画框。 */
const filled = picture(`${mask(VEINS.full)}<rect ${box} fill="${tokenOf("--accent-soft")}"/>${leaf}`);

/** 手机桌面图标（补-13）。 */
export const PNGS = [
  { file: "icon-192.png", size: 192, svg: framed },
  { file: "icon-512.png", size: 512, svg: framed },
  { file: "icon-full-512.png", size: 512, svg: filled },
  { file: "apple-touch-icon.png", size: 180, svg: filled },
];
