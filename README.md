# Sagnex 新版

先读 [开发计划](docs/03-开发计划.md)，规则看 [实体和操作](docs/01-实体和操作.md)，样子看 [界面设计](docs/02-界面设计.md)。

| 命令 | 用途 |
|---|---|
| `npm ci` | 安装依赖 |
| `npm run build`，再 `npm start` | 打包并启动，地址 http://127.0.0.1:4320 ，样式总览在 `/gallery` |
| `npm run dev` | 边改边看，地址 http://127.0.0.1:4321/gallery |
| `npm run import -- ../taskflow/data/sagnex.sqlite` | 从 taskflow 复制数据并逐项核对，结果写进 `data/导入核对表.md`。已有数据时要加 `--replace`，会先备份 |
| `npm run check` | 运行全部检查。浏览器测试用电脑上的 Chrome |

改外观只改 `packages/web/src/design`，公用零件在 `packages/web/src/ui`。测试名称要带规则编号，`tools/check-rules.ts` 会核对有没有漏。

加一种操作：在 `packages/domain/src/commands` 写明要提交的内容，在 `packages/server/src/commands` 加一个文件并登记到 `index.ts`。改数据库结构：只在 `storage/migrations.ts` 末尾加一步，不改旧的。数据在 `data` 文件夹，不进版本库，测试不会用到它。
