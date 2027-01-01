#!/usr/bin/env bash
# 启动 MCP 小程序。它和 skill 放在一起，这里只是让 .mcp.json 和以前的设置找得到它。
command -v python3 >/dev/null || { echo "Sagnex 的 MCP 需要 Python 3.9 以上，没有找到 python3。" >&2; exit 1; }
exec python3 -I -B "$(dirname "$0")/../../.claude/skills/sagnex/scripts/mcp_server.py"
