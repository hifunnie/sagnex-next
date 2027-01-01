# Sagnex

个人计划软件，在自己的电脑上运行，也可以放到自己的服务器上。一张卡片是一件事，里面有几条任务流，每条流里的任务可以有先后，也可以没有。

默认只在本机运行，别的电脑访问不到，数据都在这台电脑上。想在手机或别的电脑上用自己的这一份，见 [部署步骤](docs/10-部署步骤.md)。

## 第一次使用

需要 [Node](https://nodejs.org) 24.15 以上。

```bash
git clone https://github.com/hifunnie/sagnex-next.git && cd sagnex-next
```

```bash
npm ci && npm run build && npm start
```

再打开 http://127.0.0.1:4320 。想先看看有内容的样子，可以在另一个终端里运行 `npm run demo`，它会加进模拟数据。

## 使用

| 要做什么 | 在这个文件夹里运行 |
|---|---|
| 第一次准备，或更新之后 | `npm ci && npm run build` |
| 启动 | `npm start`，再打开 http://127.0.0.1:4320 |
| 停止 | 在启动它的终端里按 Ctrl + C |

启动它的终端要一直开着。想开机自动启动，运行 `npm run autostart`，按提示做。找不到 `npm` 时，先运行 `. ~/.nvm/nvm.sh`。

- **数据**在 `data` 文件夹。每天自动备份，放在 `data/backups`，默认留 30 天，在设置 → 备份 → 这台电脑 → 管理里可以改。
- **日志**在 `data/logs`，设置 → 日志里可以看出过的问题、导出和清空，见 [日志](docs/09-日志.md)。
- **再存一份到别处**：设置 → 备份 → 自动备份 → 添加，可以存到 U 盘、坚果云、NAS、云存储或 Google Drive，见 [备份服务](docs/07-备份服务.md)。Google Drive 要先做几步准备，见 [备份到 Google Drive](docs/11-Google-Drive备份.md)。
- **换回以前的内容**：设置 → 备份 → 这台电脑（或别的服务）→ 管理，选一份恢复。自己手里的文件用“从文件恢复”。
- **让 agent 帮忙看和改计划**：见 [MCP 和 skill](docs/05-MCP和skill.md)。

### 更新和退回

更新前先停止。换好新版的代码后，运行 `npm ci && npm run build`，再启动。数据库需要升级时会先自动备份；升级失败时，数据保持原样。

退回旧版也是换回旧代码后再运行同样的命令。如果新版升级过数据库，旧版会说明打不开，这时换用 `data/backups` 里名称带 `before-upgrade` 的那份数据库。

每一版改了什么，见 [更新记录](CHANGELOG.md)。

## 开发

先读 [接手须知](docs/00-接手须知.md)。规则看 [实体和操作](docs/01-实体和操作.md)，样子看 [界面设计](docs/02-界面设计.md)，代码怎么分看 [开发计划](docs/03-开发计划.md)。

| 命令 | 用途 |
|---|---|
| `npm run dev` | 边改边看样式总览，地址 http://127.0.0.1:4321/gallery |
| `npm run check` | 运行全部检查。浏览器测试用电脑上的 Chrome |
| `npm run smooth` | 测流畅度，用自己的临时数据 |
| `npm run demo` | 把模拟数据加进正在 4320 端口运行的程序，会先自动备份 |

- 改外观只改 `packages/web/src/design`，公用零件在 `packages/web/src/ui`。
- 测试名称要带规则编号，`tools/check-rules.ts` 会核对有没有漏。
- 加一种操作：在 `packages/domain/src/commands` 写明要提交的内容，在 `packages/server/src/commands` 加一个文件并登记到 `index.ts`。要给 agent 用，再加到 `packages/domain/src/agent/tools.ts` 和 `packages/server/src/agent/writes.ts`。
- 改标志：改 `packages/web/src/ui/brand-shape.ts`，再运行 `npm run icons` 重新画图标文件。
- 加一种登录方式：在 `packages/server/src/access` 写一个文件，登记到 `index.ts`，再加进 `contract.test.ts`。
- 加一种备份服务：加到 [putget](https://github.com/hifunnie/putget) 里，再按[备份服务](docs/07-备份服务.md)第十一节换成新的版本号。
- 改数据库结构：只在 `storage/migrations.ts` 末尾加一步，不改旧的。
- 发新版：改全部 `package.json` 和 `.claude/skills/sagnex/skill-bundle.toml` 里的版本号，写更新记录，检查通过后打标签。

## 作者

- [hifunnie](https://github.com/hifunnie)：提出想法、决定设计、试用和把关
- [Claude](https://claude.com/claude-code)（Anthropic 的 AI）：合作者，编写代码、测试和文档

## 来源和授权

代码用 [MIT](LICENSE) 授权，可以随意使用、修改和分发，保留版权说明就行。

理念、界面方向和标志来自 [DestineG/SagnexV3](https://github.com/DestineG/SagnexV3)，代码重新编写。标志属于原作者，不在 MIT 授权的范围里。
