import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { request } from "node:http";
import { createServer, type ServerOptions } from "node:https";
import path from "node:path";

/** 自己签的证书，只给测试用。 */
function certificate(folder: string): ServerOptions {
  const [key, cert] = [path.join(folder, "key.pem"), path.join(folder, "cert.pem")];
  const about = ["-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:prime256v1", "-nodes", "-days", "2", "-subj", "/CN=plan.test"];
  execFileSync("openssl", ["req", "-x509", ...about, "-keyout", key, "-out", cert], { stdio: "ignore" });
  return { key: readFileSync(key), cert: readFileSync(cert) };
}

export interface Network {
  /** 现在这台设备登录的账号，null 是没有登录，例如从公网来的 */
  account: string | null;
  close: () => void;
}

/** 照 Tailscale 的做法转发：加密，去掉别人自己写的账号，附上真的账号；找不到后面的程序时回答 502。 */
export async function openNetwork(outside: URL, inside: string, folder: string): Promise<Network> {
  const network: Network = { account: null, close: () => server.close() };
  const server = createServer(certificate(folder), (from, to) => {
    const headers = { ...from.headers, "x-forwarded-for": "100.64.0.2", "x-forwarded-proto": "https" };
    for (const name of Object.keys(headers)) if (name.startsWith("tailscale-")) Reflect.deleteProperty(headers, name);
    if (network.account) Object.assign(headers, { "tailscale-user-login": network.account });
    const onward = request(new URL(from.url ?? "/", inside), { method: from.method ?? "GET", headers }, (answer) => {
      to.writeHead(answer.statusCode ?? 502, answer.headers);
      answer.pipe(to);
      answer.on("error", () => to.destroy());
    });
    onward.on("error", () => (to.headersSent ? to.destroy() : to.writeHead(502).end()));
    to.on("close", () => onward.destroy());
    from.pipe(onward);
  });
  await new Promise<void>((ready) => server.listen(Number(outside.port), "127.0.0.1", ready));
  return network;
}
