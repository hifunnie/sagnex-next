# Sagnex 新版

先读 [开发计划](docs/03-开发计划.md)，规则看 [实体和操作](docs/01-实体和操作.md)，样子看 [界面设计](docs/02-界面设计.md)。

| 命令 | 用途 |
|---|---|
| `npm ci` | 安装依赖 |
| `npm run build`，再 `npm start` | 打包并启动，地址 http://127.0.0.1:4320 ，样式总览在 `/gallery` |
| `npm run dev` | 边改边看，地址 http://127.0.0.1:4321/gallery |
| `npm run check` | 运行全部检查。浏览器测试用电脑上的 Chrome |

改外观只改 `packages/web/src/design`，公用零件在 `packages/web/src/ui`。测试名称要带规则编号，`tools/check-rules.ts` 会核对有没有漏。
