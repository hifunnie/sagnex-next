import { ask, bodyOf, bytesOf, checkedAddress, folderParts, problemOf, siteAnd, tagsIn, textsIn } from "./online.ts";
import { PART, type Place, type ServiceKind, ServiceProblem, type StoredFile, type Values } from "./service.ts";

const LIST_BODY = '<?xml version="1.0" encoding="utf-8"?><D:propfind xmlns:D="DAV:"><D:prop><D:resourcetype/><D:getcontentlength/></D:prop></D:propfind>';
/** 上一层文件夹还没有时，不同服务会用这两种回答 */
const NO_PARENT = [404, 409];
/** 文件夹已经在了 */
const EXISTS = 405;

type Send = (method: string, path: string, init: { signal: AbortSignal; body?: string | Buffer<ArrayBuffer>; headers?: Record<string, string> }) => Promise<Response>;

/** 从回答里找出这一层的文件。每一项的 href 可能是完整网址，也可能只有路径。 */
function filesIn(xml: string, folder: URL): StoredFile[] {
  return tagsIn(xml, "response").flatMap((response) => {
    const [href = ""] = textsIn(response, "href");
    if (!URL.canParse(href, folder.href) || /<(?:[\w.-]+:)?collection[\s/>]/.test(response)) return [];
    const last = new URL(href, folder).pathname.split("/").at(-1) ?? "";
    try {
      return last === "" ? [] : [{ name: decodeURIComponent(last), bytes: bytesOf(textsIn(response, "getcontentlength")[0]) }];
    } catch {
      return [];
    }
  });
}

/** 一层层建好文件夹。已经有的不算错。 */
async function makeFolders(send: Send, parts: readonly string[], signal: AbortSignal): Promise<void> {
  for (let depth = 1; depth <= parts.length; depth += 1) {
    const res = await send("MKCOL", `${parts.slice(0, depth).join("/")}/`, { signal });
    await bodyOf(res);
    if (!res.ok && res.status !== EXISTS) throw NO_PARENT.includes(res.status) ? wrongAddress() : problemOf(res.status);
  }
}

const wrongAddress = () => new ServiceProblem("wrong", "这个地址存不进去，请核对地址");

function openWebdav({ url = "", user = "", password = "", folder = "" }: Values): Place {
  const base = checkedAddress(url);
  const parts = folderParts(folder);
  const place = new URL(parts.map((part) => `${part}/`).join(""), base);
  const authorization = `Basic ${Buffer.from(`${user}:${password}`).toString("base64")}`;
  const send: Send = (method, path, { headers, ...init }) => ask(new URL(path, base), { ...init, method, headers: { ...headers, authorization } });
  const pathOf = (name: string) => [...parts, encodeURIComponent(name)].join("/");
  const upload = async (name: string, content: Buffer, signal: AbortSignal) => {
    const res = await send("PUT", pathOf(name), { signal, body: Buffer.from(content), headers: { "content-type": "application/octet-stream" } });
    await bodyOf(res);
    return res;
  };
  const remove: Place["remove"] = async (name, signal) => {
    const res = await send("DELETE", pathOf(name), { signal });
    await bodyOf(res);
    if (!res.ok && res.status !== 404) throw problemOf(res.status);
  };

  return {
    put: async (name, content, signal) => {
      const part = name + PART;
      let res = await upload(part, content, signal);
      if (NO_PARENT.includes(res.status)) {
        await makeFolders(send, parts, signal);
        res = await upload(part, content, signal);
      }
      if (!res.ok) throw NO_PARENT.includes(res.status) || res.status === EXISTS ? wrongAddress() : problemOf(res.status);
      const moved = await send("MOVE", pathOf(part), { signal, headers: { destination: new URL(pathOf(name), base).href, overwrite: "T" } });
      await bodyOf(moved);
      if (moved.ok) return;
      await remove(part, signal).catch(() => undefined);
      throw problemOf(moved.status);
    },
    list: async (signal) => {
      const res = await send("PROPFIND", parts.map((part) => `${part}/`).join(""), { signal, body: LIST_BODY, headers: { depth: "1", "content-type": "application/xml" } });
      const xml = await bodyOf(res);
      if (res.status === 404) return [];
      if (res.status !== 207) throw res.ok || res.status === EXISTS ? new ServiceProblem("wrong", "这个地址不是 WebDAV，请核对地址") : problemOf(res.status);
      return filesIn(xml, place);
    },
    get: async (name, signal) => {
      const res = await send("GET", pathOf(name), { signal });
      if (res.ok) return Buffer.from(await res.arrayBuffer());
      await bodyOf(res);
      throw res.status === 404 ? new ServiceProblem("other", "那边找不到这份备份") : problemOf(res.status);
    },
    remove,
  };
}

export const webdavService: ServiceKind = {
  id: "webdav",
  name: "WebDAV",
  about: "坚果云、Nextcloud 和很多家用 NAS",
  online: true,
  fields: [
    { id: "url", label: "地址", kind: "address", required: true, initial: "", example: "https://dav.jianguoyun.com/dav/", about: "坚果云填 https://dav.jianguoyun.com/dav/。局域网里的 NAS 可以用 http，但密码会不加密地传输" },
    { id: "user", label: "账号", kind: "text", required: true, initial: "" },
    { id: "password", label: "密码", kind: "secret", required: true, initial: "", about: "尽量用能单独作废的应用密码。坚果云在“账户信息 → 安全选项”里添加，不能用登录密码" },
    { id: "folder", label: "文件夹", kind: "text", required: false, initial: "Sagnex", about: "没有时会自动新建" },
  ],
  placeOf: ({ url = "", folder = "" }) => siteAnd(url, folder),
  open: (values) => openWebdav(values),
};
