import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { PNGS, PUBLIC, tabIcon, tokenOf } from "../tools/icons/draw.ts";

const file = (name: string) => readFileSync(path.join(PUBLIC, name));

/** 两张图差多少，0 是完全一样，1 是黑和白。 */
const difference = (page: Page, sources: string[], size: number) =>
  page.evaluate(
    async ([urls, side]) => {
      const pixels = await Promise.all(
        urls.map(async (url) => {
          const image = Object.assign(new Image(), { src: url });
          await image.decode();
          if (image.naturalWidth !== side && !url.includes("svg")) throw new Error(`大小不对：${image.naturalWidth}`);
          const pen = Object.assign(document.createElement("canvas"), { width: side, height: side }).getContext("2d")!;
          pen.drawImage(image, 0, 0, side, side);
          return pen.getImageData(0, 0, side, side).data;
        }),
      );
      return pixels[0]!.reduce((sum, value, at) => sum + Math.abs(value - pixels[1]![at]!), 0) / pixels[0]!.length / 255;
    },
    [sources, size] as const,
  );

test("样-8 图标文件和页面里的标志是同一个形状和颜色；改了形状要重新运行 npm run icons", async ({ page }) => {
  expect(file("icon.svg").toString()).toBe(tabIcon());
  for (const { file: name, size, svg } of PNGS) {
    const sources = [`data:image/png;base64,${file(name).toString("base64")}`, `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`];
    expect(await difference(page, sources, size), name).toBeLessThan(0.005);
  }
});

test("补-13 添加到手机桌面时有图标和名称，每个文件都读得到", async ({ page, request }) => {
  await page.goto("/");
  const link = (rel: string) => page.locator(`link[rel="${rel}"]`).getAttribute("href");
  const answer = await request.get((await link("manifest"))!);
  expect(answer.headers()["content-type"]).toContain("application/manifest+json");
  const manifest = (await answer.json()) as { name: string; display: string; theme_color: string; icons: { src: string }[] };
  expect(manifest).toMatchObject({ name: "Sagnex", display: "standalone", theme_color: tokenOf("--bg-page") });
  for (const src of [...manifest.icons.map((icon) => icon.src), (await link("apple-touch-icon"))!]) {
    expect((await request.get(src)).headers()["content-type"], src).toBe("image/png");
  }
});
