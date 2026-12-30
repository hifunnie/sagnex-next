#!/usr/bin/env bash
# 启动 MCP 小程序。有的程序打开时找不到 nvm 装的 node，这里帮它找一下。
set -e
cd "$(dirname "$0")/../.."
command -v node >/dev/null || . "${NVM_DIR:-$HOME/.nvm}/nvm.sh" >/dev/null
exec node packages/mcp/src/main.ts
