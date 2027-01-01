"""Sagnex 的 MCP 小程序：把 agent 的话转给正在运行的 Sagnex，再把结果交回去。

规则见 docs/05。只用 Python 自带的功能（3.9 以上），不读写计划的数据。
标准输出用来和 agent 通话，这里不能用 print。
"""

from __future__ import annotations

import http.client
import json
import os
import socket
import ssl
import sys
import uuid
from pathlib import Path
from urllib.parse import urlsplit

TIMEOUT_S = 15
LOCAL = "local"
LOCAL_HOSTS = ("127.0.0.1", "localhost")
# 转发的服务找不到后面的程序
NOT_BEHIND = (502, 503, 504)
PROTOCOLS = ("2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05")
# 有的 Python 不知道系统的证书放在哪里
CERTIFICATES = ("/etc/ssl/cert.pem", "/etc/ssl/certs/ca-certificates.crt", "/etc/pki/tls/certs/ca-bundle.crt")
# 这次连接的编号，撤销时用来认出哪些是自己做的（接口-20）
SESSION = str(uuid.uuid4())

SPEC = json.loads((Path(__file__).resolve().parent / "tools.json").read_text("utf-8"))
HOW = "要以 https:// 开头，只写到域名，例如 https://plan.example.ts.net。"


class Problem(Exception):
    """说给用户听的原因。"""


def remembered():
    return Path.home() / ".sagnex" / "address"


def origin_of(text):
    """核对地址，写成“协议://域名”。不是本机的必须加密（部署-16）。"""
    try:
        url = urlsplit(text.strip())
        host, port = url.hostname, url.port
    except ValueError:
        host, url, port = None, urlsplit(""), None
    local = url.scheme == "http" and host in LOCAL_HOSTS
    plain = url.path in ("", "/") and not (url.query or url.fragment or "@" in url.netloc)
    if not host or not host.isascii() or any(c.isspace() for c in host) or not plain or not (local or url.scheme == "https"):
        raise Problem(f"地址写得不对（{text}）。{HOW}")
    shown = f"[{host}]" if ":" in host else host
    usual = {"http": 80, "https": 443}[url.scheme]
    return f"{url.scheme}://{shown}" + (f":{port}" if port not in (None, usual) else "")


def home():
    """连哪一份 Sagnex（接口-26）。"""
    given = os.environ.get("SAGNEX_URL")
    if given:
        try:
            return origin_of(given)
        except Problem as problem:
            raise Problem(f"SAGNEX_URL 里的{problem}请用户改好再试。") from None
    try:
        saved = remembered().read_text("utf-8").strip()
    except FileNotFoundError:
        saved = ""
    except (OSError, UnicodeError):
        raise Problem(f"读不了记住的地址（{remembered()}）。请用户看看这个文件。") from None
    return origin_of(saved or f"http://127.0.0.1:{os.environ.get('SAGNEX_PORT') or '4320'}")


def not_reached(where):
    """部署-18：连不上时，说明是连哪里、该检查什么。"""
    if where.startswith("http://"):
        return (f"Sagnex 没有在运行（{where}）。请用户在 Sagnex 的文件夹里运行 npm start，再试一次。"
                "Sagnex 在别的机器上时，请用户说出它的地址，再用 connect 记住。")
    return f"连不上 {where} 的 Sagnex。请用户检查：这台电脑有没有登录 Tailscale，那台机器有没有开着，Sagnex 有没有在运行。"


def open_to(where):
    url = urlsplit(where)
    if url.scheme == "http":
        return http.client.HTTPConnection(url.hostname, url.port, timeout=TIMEOUT_S)
    context = ssl.create_default_context()
    if not context.cert_store_stats()["x509_ca"]:
        for file in CERTIFICATES:
            if os.path.isfile(file):
                context.load_verify_locations(file)
                break
    return http.client.HTTPSConnection(url.hostname, url.port, timeout=TIMEOUT_S, context=context)


def compact(value):
    """空的项不写，让 agent 少读一些。"""
    if isinstance(value, dict):
        return {key: compact(item) for key, item in value.items() if item is not None}
    if isinstance(value, list):
        return [compact(item) for item in value]
    return value


def ask(where, tool, given):
    """把一次工具调用转给 Sagnex，和页面走同一个入口（部署-17）。"""
    connection = open_to(where)
    try:
        try:
            connection.connect()
        except OSError:
            raise Problem(not_reached(where)) from None
        try:
            connection.request("POST", f"/api/agent/{SESSION}/{tool}", body=json.dumps(given).encode(),
                               headers={"Origin": where, "Content-Type": "application/json"})
            response = connection.getresponse()
            status, raw = response.status, response.read()
        except socket.timeout:
            raise Problem("Sagnex 太久没有回应。改动可能已经写入，请先看一次再决定要不要重做。") from None
        except (OSError, http.client.HTTPException):
            raise Problem("和 Sagnex 的连接中途断了。改动可能已经写入，请先看一次再决定要不要重做。") from None
    finally:
        connection.close()
    if status in NOT_BEHIND:
        raise Problem(not_reached(where))
    try:
        body = json.loads(raw)
    except ValueError:
        body = None
    if 200 <= status < 300 and body is not None:
        return json.dumps(compact(body), ensure_ascii=False, separators=(",", ":"))
    reason = body.get("error") if isinstance(body, dict) else "NOT_FOUND"
    if reason == "NOT_FOUND":
        raise Problem(f"{where} 没有给 agent 用的接口：可能不是 Sagnex，也可能版本太旧。请用户核对地址，或更新并重新启动它。")
    raise Problem(reason if isinstance(reason, str) else "出错了。")


def connect(given):
    """接口-25：先试一次，连得上才记住。"""
    address = given.get("address")
    if not isinstance(address, str) or not address.strip():
        raise Problem(f"没有写地址。{HOW}连本机写 {LOCAL}。")
    if os.environ.get("SAGNEX_URL"):
        raise Problem("启动时已经用 SAGNEX_URL 设了地址，以它为准。请用户改那里。")
    file = remembered()
    if address.strip() == LOCAL:
        try:
            file.unlink()
        except FileNotFoundError:
            pass
        return f"改回本机了：{home()}"
    where = origin_of(address)
    ask(where, "list_cards", {})
    file.parent.mkdir(exist_ok=True)
    draft = file.with_name("address.new")
    draft.write_text(where + "\n", "utf-8")
    os.replace(draft, file)
    return f"连上了，以后都连 {where}。"


def call(params):
    name, given = params.get("name"), params.get("arguments") or {}
    try:
        if name not in {tool["name"] for tool in SPEC["tools"]}:
            raise Problem(f"没有这个工具：{name}")
        if not isinstance(given, dict):
            raise Problem("工具的参数要写成一个对象。")
        text, failed = connect(given) if name == "connect" else ask(home(), name, given), False
    except Problem as problem:
        text, failed = str(problem), True
    except OSError as error:
        text, failed = f"读写文件时出错了：{error.strerror}", True
    return {"content": [{"type": "text", "text": text}], "isError": failed}


def answer(message):
    method, params = message.get("method"), message.get("params") or {}
    if method == "initialize":
        wanted = params.get("protocolVersion")
        return {"protocolVersion": wanted if wanted in PROTOCOLS else PROTOCOLS[0], "capabilities": {"tools": {}},
                "serverInfo": {"name": "sagnex", "version": SPEC["version"]}, "instructions": SPEC["instructions"]}
    if method == "ping":
        return {}
    if method == "tools/list":
        return {"tools": SPEC["tools"]}
    if method == "tools/call":
        return call(params)
    return None


def main():
    def send(**reply):
        sys.stdout.buffer.write(json.dumps({"jsonrpc": "2.0", **reply}, ensure_ascii=False).encode() + b"\n")
        sys.stdout.buffer.flush()

    for line in sys.stdin.buffer:
        if not line.strip():
            continue
        try:
            message = json.loads(line)
        except ValueError:
            send(id=None, error={"code": -32700, "message": "Parse error"})
            continue
        if not isinstance(message, dict) or not isinstance(message.get("params", {}), dict):
            send(id=None, error={"code": -32600, "message": "Invalid Request"})
            continue
        if "id" not in message or "method" not in message:
            continue
        result = answer(message)
        if result is None:
            send(id=message["id"], error={"code": -32601, "message": "Method not found"})
        else:
            send(id=message["id"], result=result)


if __name__ == "__main__":
    try:
        main()
    except (BrokenPipeError, KeyboardInterrupt):
        pass
