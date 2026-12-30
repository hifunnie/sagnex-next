import { isIPv4 } from "node:net";
import { ServiceProblem } from "./service.ts";

const LOCAL_NAMES = /^(localhost|.+\.(localhost|local|lan|home\.arpa))$/;
const LOCAL_IPV4 = /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/;
const LOCAL_IPV6 = /^\[(::1|f[cd][0-9a-f]{2}:.*|fe80:.*)\]$/;

const isLocal = (host: string) => (isIPv4(host) ? LOCAL_IPV4.test(host) : LOCAL_NAMES.test(host) || LOCAL_IPV6.test(host));

/** 核对填的网址，返回的路径以 / 结尾。只有本机和局域网能用 http（备份-10）。 */
export function checkedAddress(text: string): URL {
  const full = /^[a-z][a-z\d+.-]*:\/\//i.test(text) ? text : `https://${text}`;
  const url = URL.canParse(full) ? new URL(full) : null;
  if (!url || !["http:", "https:"].includes(url.protocol)) throw new ServiceProblem("wrong", "地址写得不对，应该像 https://dav.example.com/dav/");
  if (url.username || url.password) throw new ServiceProblem("wrong", "地址里不要带账号和密码，请填在下面");
  if (url.search || url.hash) throw new ServiceProblem("wrong", "地址里不要带 ? 和 # 后面的内容");
  if (url.protocol === "http:" && !isLocal(url.hostname)) throw new ServiceProblem("wrong", "网上的地址要以 https 开头，不然密码会不加密地传出去");
  if (!url.pathname.endsWith("/")) url.pathname += "/";
  return url;
}

/** 哪个网站的哪里，显示给用户看。不带账号和密码。 */
export function siteAnd(url: string, ...parts: readonly string[]): string {
  const full = url.includes("://") ? url : `https://${url}`;
  return [URL.canParse(full) ? new URL(full).host : "", ...parts].filter((part) => part !== "").join(" / ");
}

/** 对方写的大小。没写或看不懂时为 null。 */
export const bytesOf = (text: string | undefined) => (text !== undefined && /^\d+$/.test(text) ? Number(text) : null);

/** 文件夹的每一层，编码成网址里的写法。 */
export function folderParts(folder: string): string[] {
  const parts = folder.split("/").filter((part) => part !== "");
  if (parts.some((part) => part === "." || part === "..")) throw new ServiceProblem("wrong", "文件夹名称不能是 . 或 ..");
  return parts.map(encodeURIComponent);
}

const CERTIFICATE = /CERT|SELF_SIGNED|UNABLE_TO_VERIFY|TLS_ALTNAME/;

/** 发一次请求。连不上、要求转到别处时说明原因，其他结果由各个服务自己看。 */
export async function ask(url: URL, init: RequestInit & { signal: AbortSignal }): Promise<Response> {
  const res = await fetch(url, { ...init, redirect: "manual" }).catch((error: unknown) => {
    init.signal.throwIfAborted();
    const { code = "" } = ((error as Error).cause ?? {}) as { code?: string };
    if (CERTIFICATE.test(code)) throw new ServiceProblem("wrong", "对方网站的证书有问题，不能保证安全，没有继续");
    throw new ServiceProblem("unreachable", "连不上，请看看网络和地址");
  });
  // 跟过去会把密码也带过去（备份-11）。
  if (res.status >= 300 && res.status < 400) throw new ServiceProblem("wrong", "对方要求转到别的地址，请核对地址，直接填最后的那个");
  return res;
}

/** 没成功时读完对方的回答，不然连接会一直占着。 */
export const bodyOf = (res: Response) => res.text().catch(() => "");

/** 两种网上服务共同的结果。message 里不放对方的原文。 */
export function problemOf(status: number): ServiceProblem {
  if (status === 401) return new ServiceProblem("wrong", "账号或密码不对");
  if (status === 403) return new ServiceProblem("wrong", "没有权限，请核对账号、密码和位置");
  if (status === 507) return new ServiceProblem("full", "那边的空间不够了");
  if (status === 413) return new ServiceProblem("full", "超过了那边允许的大小");
  if (status === 429 || status >= 500) return new ServiceProblem("unreachable", `对方现在忙不过来（${status}）`);
  return new ServiceProblem("other", `对方没有接受（${status}）`);
}

const ENTITIES: Readonly<Record<string, string>> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const unescape = (text: string) =>
  text.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (whole: string, hex?: string, decimal?: string, name?: string) => {
    if (name) return ENTITIES[name] ?? whole;
    const code = hex ? parseInt(hex, 16) : Number(decimal);
    return code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  });

/** XML 里每个叫这个名称的标签，里面的内容。不管前缀，例如 D:href。同名的标签不会一层套一层，所以够用。 */
export const tagsIn = (xml: string, name: string) =>
  Array.from(xml.matchAll(new RegExp(`<(?:[\\w.-]+:)?${name}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:[\\w.-]+:)?${name}\\s*>`, "g")), (match) => match[1] ?? "");
export const textsIn = (xml: string, name: string) => tagsIn(xml, name).map((text) => unescape(text.trim()));
