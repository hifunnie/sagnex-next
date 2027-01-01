"""用真的 skill-hub 在临时文件夹里装一遍：安装，检查，真的用一次，卸载。

用法：python tools/check-store.py skill-hub的文件夹 仓库地址 提交编号
"""

import http.server
import json
import os
import subprocess
import sys
import tempfile
import threading
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")
hub, url, commit = Path(sys.argv[1]).resolve(), sys.argv[2], sys.argv[3]

CATALOG = f"""schema_version = 1

[capabilities.sagnex]
type = "bundle"
trust = "own"
description = "Sagnex"
tags = ["planning"]
default_bootstrap = false

[capabilities.sagnex.source]
kind = "git"
url = "{url}"
commit = "{commit}"
subpath = ".claude/skills/sagnex"
manifest = "skill-bundle.toml"
"""


class FakeSagnex(http.server.BaseHTTPRequestHandler):
    def do_POST(self):
        self.rfile.read(int(self.headers["Content-Length"]))
        body = '{"cards":["春节去云南"]}'.encode()
        self.send_response(200)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *_):
        pass


def use(program, env, name, given):
    """像 agent 那样启动装好的小程序，调用一个工具。"""
    line = json.dumps({"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": {"name": name, "arguments": given}})
    done = subprocess.run([sys.executable, "-I", "-B", str(program)], input=line.encode() + b"\n", env=env, capture_output=True, timeout=60)
    assert done.stdout, done.stderr.decode("utf-8", "replace")
    result = json.loads(done.stdout)["result"]
    print(name, "→", result["content"][0]["text"])
    assert not result["isError"]
    return result["content"][0]["text"]


with tempfile.TemporaryDirectory() as temp:
    root = Path(temp).resolve()
    user, store = root / "user", root / "hub"
    user.mkdir()
    (root / "catalog.toml").write_text(CATALOG, encoding="utf-8")
    env = {key: value for key, value in os.environ.items() if not key.startswith("SAGNEX_")}
    env.update(HOME=str(user), USERPROFILE=str(user), PYTHONPATH=str(hub / "src"), PYTHONUTF8="1")

    def shub(*args):
        print("$ shub", *args, flush=True)
        places = ["--user-home", str(user), "--hub-home", str(store), "--catalog", str(root / "catalog.toml")]
        subprocess.run([sys.executable, "-B", "-m", "skill_hub", *args, *places], env=env, check=True, timeout=180)

    shub("install", "sagnex", "--to", "agy,codex")
    shub("doctor", "--unit", "sagnex", "--mcp-smoke")
    [program] = store.glob("installed/**/mcp_server.py")
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), FakeSagnex)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    use(program, env, "connect", {"address": f"http://127.0.0.1:{server.server_port}"})
    assert "春节去云南" in use(program, env, "today", {})
    shub("revert", "--yes")
    assert not list(store.glob("installed/**/mcp_server.py")), "没有卸载干净"
    assert (user / ".sagnex" / "address").is_file(), "卸载不应该删掉记住的地址"
    server.shutdown()
print("从商店安装、使用、卸载都正常。")
