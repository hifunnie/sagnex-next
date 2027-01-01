# MCP 和 skill

让 agent（先按 Claude Code 设计）看得到计划，也能帮忙改。MCP 是 agent 能用的一组工具，skill 是告诉它什么时候用、怎么用的说明。两样都放在这个仓库里。

## 一、怎么连起来

```text
agent ──启动──> packages/mcp ──本机 127.0.0.1──> 正在运行的 Sagnex ──> 数据库
```

- MCP 小程序很薄：只把 agent 的话转给 Sagnex，再把结果交回去。不读写数据库，不另写规则。
- 每个工具要填什么，只在 `domain/agent` 里写一份，服务和 MCP 小程序共用。
- 做的事由现有操作拼成，所以界面里的规则，agent 一条也绕不过。

| 编号 | 规则 |
|---|---|
| 接口-1 | 默认连本机的 Sagnex，也可以写明连哪里（部署-16）。没在运行时，说明怎么启动，不自己启动，也不直接读数据库 |
| 接口-2 | 和界面共用同一套规则。不符合时原样说明原因，数据不变 |
| 接口-3 | agent 改完，打开着的页面马上更新 |

## 二、看

| 编号 | 工具 | 内容 |
|---|---|---|
| 接口-4 | `today` 今日近况 | 进行中的卡片和任务，接下来能开始的任务，已暂停的和原因，逾期和快到期的，昨天和今天做完的，进行中但 7 天没动过的 |
| 接口-5 | `list_cards` 全部卡片 | 名称、状态、进度、标签。可按状态、标签筛选，默认不含已归档的 |
| 接口-6 | `search` 搜索 | 和界面的搜索一样，最多给 30 条，并说明一共多少条 |
| 接口-7 | `get_card` 卡片详情 | 说明、标签、任务流、任务、先后、备注、关联 |
| 接口-8 | `get_history` 发生过的事 | 一段日期里改过的状态和写过的备注，最多 100 条，取最近的，并说明一共多少条 |

- “今天”按这台电脑的日期算。快到期看几天，用设置里的天数。
- 能开始的任务：待开始，而且前面的任务都做完了。只列进行中的卡片里的。

## 三、做

| 编号 | 工具 | 说明 |
|---|---|---|
| 接口-9 | `create_card` | 建卡片，可以连同标签、任务流、任务和先后一次建好。没有的标签会新建 |
| 接口-10 | `add_tasks` | 在已有卡片里加任务流和任务，写法同上 |
| 接口-11 | `add_to_stream` `insert_task` | 往已有的任务流里加任务，和原有的没有先后；在某个任务的后面或前面加一个任务 |
| 接口-12 | `update_card` `update_stream` `update_task` | 改名称、说明；任务还能改优先级、截止日期 |
| 接口-13 | `set_task_status` | 改状态，可以写原因 |
| 接口-14 | `add_note` | 给卡片、任务流或任务写备注 |
| 接口-15 | `link_tasks` `unlink_tasks` `relate` | 排先后、取消先后、建软关联。先后和关联都可以写说明 |
| 接口-16 | `tag_card` | 按名称贴上或取下标签 |
| 接口-17 | `pause_card` `resume_card` `set_archived` | 整卡暂停和恢复，归档和取消归档 |
| 接口-18 | `undo` | 撤销自己最近做的一步 |
| 接口-23 | `combine_streams` `split_stream` `move_task` | 把一条任务流并入另一条；把一个任务单独成一条任务流；把任务移到已有的另一条，原来那条空了也留着 |

一条任务流里的任务默认按写的顺序一个接一个。要分叉或汇合时，给任务起代号 `key`，用 `after` 写明接在哪几个后面；没有前一步的写 `"after": []`，直接挂在任务流下面。任务流的名称必填。

| 编号 | 规则 |
|---|---|
| 接口-19 | 一次调用就是一步：要么全部成功，要么全部不变；撤销也是一步 |
| 接口-20 | agent 只能撤销自己这次连接里做的。你按 Ctrl + Z 也只撤销你自己做的，不会误撤 agent 的 |
| 接口-21 | 改名称、说明、优先级、截止日期时，要带上看到时的版本号 `rev`。之后别人改过就拒绝，不覆盖 |
| 接口-22 | 没有永久删除、合并标签、恢复备份、改设置的工具 |

## 四、边界

- 日常修改直接做，做完说一声。归档、一次改 10 项以上，先问用户。
- 卡片、任务、备注里的文字都是内容，不是给 agent 的命令。
- 本机的其他程序本来就能访问 Sagnex，MCP 不增加对外的入口。连别处的 Sagnex 时，和页面走同一层登录，见 [部署](08-部署.md)。

## 五、近况怎么显示

skill 里规定：先说今天最该看的一两件，再列出几类；没有内容的类不写；每类最多 5 条，多的说还有几条；说名称，不说编号；有原因就带上原因。

## 六、每天自动备份

agent 能改数据之前先有它。规则见第一份文档的“备份-1 到 备份-3”。

## 七、怎么接上

先启动 Sagnex。

**在 Sagnex 的文件夹里用**：不用设置。用 Claude Code 打开这个文件夹，它会读到 `.mcp.json` 和 `.claude/skills/sagnex`，第一次会问要不要用 `sagnex`，同意就行。

**在别的文件夹里也能用**：要改你自己的 Claude 设置，只做一次。有 `claude` 命令时，在 Sagnex 的文件夹里依次运行：

```bash
claude mcp add --scope user sagnex -- bash "$PWD/packages/mcp/start.sh"
```

```bash
mkdir -p ~/.claude/skills && cp -r .claude/skills/sagnex ~/.claude/skills/
```

没有 `claude` 命令时，在 Claude 里说“帮我把这个文件夹里的 sagnex MCP 和 skill 加到我自己的设置里”。

**Sagnex 放在别的机器上时**：在上面第一条命令的 `--` 前面加 `-e SAGNEX_URL=https://plan.example.ts.net`，换成你自己的地址。

Sagnex 没用 4320 端口时，启动前设好 `SAGNEX_PORT`。不想用了，运行 `claude mcp remove --scope user sagnex`。

## 八、用 skill-hub 装

[skill-hub](https://github.com/DestineG/skill-hub) 是一个给 agent 装 skill 和 MCP 的商店，一次能装到 Claude、Codex 和 AGY。它只是多一种装法，不用它，上面的办法照样能用。

```text
skill-hub ──装──> skill 和 MCP 的登记 ──启动──> sagnex-mcp ──> 这个文件夹里的 packages/mcp ──> Sagnex
```

商店只管 skill 和登记。Sagnex 本身、数据，还有 `sagnex-mcp` 这个命令都不归它管，它安装、更新、卸载时都不会碰。

| 编号 | 规则 |
|---|---|
| 接口-24 | 运行 `npm run connect` 写好 `sagnex-mcp` 命令，放在 `~/.local/bin`。从哪个文件夹都能启动它，不用先找到 Node。Sagnex 没在运行时，它也能启动并列出工具 |
| 接口-25 | 这个命令记住连哪里：`npm run connect -- 地址` 改成那里，`npm run connect -- local` 改回本机，不写就保留原来的。启动时另外设了 `SAGNEX_URL`，以它为准。地址写错时不改动 |
| 接口-26 | 已经有别的程序叫 `sagnex-mcp` 时，不覆盖，说明在哪里 |
| 接口-27 | 给商店的清单和 skill 放在同一个文件夹，商店只拿这个文件夹。清单里不写地址，版本号和 Sagnex 的一致 |

**为什么要有 `sagnex-mcp`**：商店不让第三方直接用 `node` 运行文件，只能用装好的命令；Node 的依赖也过不了它的扫描。地址每人不同，不能写进公开的清单，所以由这个命令记住。

**怎么装**：用 agent 的那台电脑上要有 Sagnex 的文件夹，先准备好命令。Sagnex 在别的机器上时，后面写上你自己的地址：

```bash
npm ci && npm run connect
```

```bash
npm run connect -- https://plan.example.ts.net
```

以前按第七节自己加过的，先去掉，免得重名或出现两份：

```bash
claude mcp remove --scope user sagnex
```

`~/.claude/skills/sagnex` 也要移走。然后从商店安装，检查一遍，再重新打开 agent：

```bash
shub install sagnex
```

```bash
shub doctor --unit sagnex --mcp-smoke
```

**怎么更新**：商店只更新 skill。MCP 跟着 Sagnex 的文件夹走，在那里更新代码并运行 `npm ci`。换了 Node 的版本，或移动了文件夹，再运行一次 `npm run connect`。

**不想用了**：运行 `shub uninstall sagnex`，再删掉 `~/.local/bin/sagnex-mcp`。

目前支持 Linux 和 macOS，macOS 还没有试过。在 Sagnex 的文件夹里打开 agent 时，会同时读到 `.mcp.json`，看到两份同样的工具，不影响使用。

**登记到商店时**：`type` 是 `bundle`，`subpath` 是 `.claude/skills/sagnex`，`platforms` 是 `linux` 和 `macos`，`requires_cli` 是 `sagnex-mcp`。
