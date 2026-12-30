import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { sign } from "./s3-sign.ts";

/** 测试用的模拟服务，只在本机。 */
export interface FakeServer {
  url: string;
  files: Map<string, Buffer>;
  /** 收到过的请求 */
  asked: { method: string; path: string; headers: IncomingMessage["headers"] }[];
  /** 设了以后，每次都这样回答 */
  answer: { status: number; headers?: Record<string, string>; body?: string } | null;
  close: () => void;
}

export type Handle = (request: { method: string; url: URL; headers: IncomingMessage["headers"]; body: Buffer }, res: ServerResponse, server: FakeServer) => void;

export async function startFake(handle: Handle): Promise<FakeServer> {
  const http = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
    req.on("end", () => {
      const url = new URL(req.url ?? "/", `http://${req.headers.host}`);
      const { method = "", headers } = req;
      server.asked.push({ method, path: url.pathname + url.search, headers });
      if (server.answer) return res.writeHead(server.answer.status, server.answer.headers).end(server.answer.body);
      handle({ method, url, headers, body: Buffer.concat(chunks) }, res, server);
    });
  });
  await new Promise<void>((ready) => http.listen(0, "127.0.0.1", ready));
  const { port } = http.address() as AddressInfo;
  const close = () => {
    http.close();
    http.closeAllConnections();
  };
  const server: FakeServer = { url: `http://127.0.0.1:${port}`, files: new Map(), asked: [], answer: null, close };
  return server;
}

const DAV_USER = `Basic ${Buffer.from("me:应用密码").toString("base64")}`;
const parentOf = (path: string) => path.replace(/[^/]+\/?$/, "");

/** 像真的 WebDAV 那样：文件夹要先建，文件夹不在时回答 409，列出来的包括文件夹自己。 */
export function startWebdav(): Promise<FakeServer> {
  const folders = new Set(["/dav/"]);
  return startFake(({ method, url: { pathname: path }, headers, body }, res, { files, url }) => {
    const end = (status: number, text = "") => void res.writeHead(status).end(text);
    if (headers.authorization !== DAV_USER) return end(401);
    if (method === "PUT") {
      if (!folders.has(parentOf(path))) return end(409);
      files.set(path, body);
      return end(201);
    }
    if (method === "MKCOL") {
      if (folders.has(path)) return end(405);
      if (!folders.has(parentOf(path))) return end(409);
      folders.add(path);
      return end(201);
    }
    if (method === "PROPFIND") {
      if (!folders.has(path)) return end(404);
      const item = (href: string, type = "", size = "") =>
        `<d:response><d:href>${href.replaceAll("&", "&amp;")}</d:href><d:propstat><d:prop><d:resourcetype>${type}</d:resourcetype>${size}</d:prop></d:propstat></d:response>`;
      const here = [...files.keys()].filter((file) => parentOf(file) === path).map((file) => item(url + file, "", `<d:getcontentlength>${files.get(file)?.length}</d:getcontentlength>`));
      const inner = [...folders].filter((folder) => parentOf(folder) === path).map((folder) => item(folder, "<d:collection/>"));
      return end(207, `<?xml version="1.0"?><d:multistatus xmlns:d="DAV:">${item(path, "<d:collection/>")}${here.join("")}${inner.join("")}</d:multistatus>`);
    }
    const content = files.get(path);
    if (!content) return end(404);
    if (method === "GET") return void res.writeHead(200).end(content);
    files.delete(path);
    if (method === "MOVE") files.set(new URL(headers["destination"] as string).pathname, content);
    end(204);
  });
}

export const S3_KEYS = { keyId: "TESTID", secret: "test-secret", region: "test-1" };
/** 一次最多列几个，用来检查分几次列的情况 */
const PAGE = 2;

/** 像真的 S3 那样：核对签名，分几次列，桶名写在路径里。 */
export function startS3(): Promise<FakeServer> {
  return startFake(({ method, url, headers, body }, res, { files }) => {
    const end = (status: number, text = "") => void res.writeHead(status).end(text);
    const fail = (status: number, code: string) => end(status, `<?xml version="1.0"?><Error><Code>${code}</Code><Message>x</Message></Error>`);
    const time = String(headers["x-amz-date"]).replace(/(....)(..)(..T..)(..)(..Z)/, "$1-$2-$3:$4:$5");
    if (sign({ method, url, body }, S3_KEYS, new Date(time)).authorization !== headers.authorization) return fail(403, "SignatureDoesNotMatch");
    if (!url.pathname.startsWith("/my-bucket/")) return fail(404, "NoSuchBucket");
    const key = decodeURIComponent(url.pathname.slice("/my-bucket/".length));
    if (method === "PUT") {
      files.set(key, body);
      return end(200);
    }
    if (method === "DELETE") {
      files.delete(key);
      return end(204);
    }
    if (key) return files.has(key) ? void res.writeHead(200).end(files.get(key)) : fail(404, "NoSuchKey");
    const prefix = url.searchParams.get("prefix") ?? "";
    const from = Number(url.searchParams.get("continuation-token") ?? 0);
    const keys = [...files.keys()].filter((name) => name.startsWith(prefix) && !name.slice(prefix.length).includes("/")).toSorted();
    const items = keys.slice(from, from + PAGE).map((name) => `<Contents><Key>${name.replaceAll("&", "&amp;")}</Key><Size>${files.get(name)?.length}</Size></Contents>`);
    const next = from + PAGE < keys.length ? `<NextContinuationToken>${from + PAGE}</NextContinuationToken>` : "";
    end(200, `<?xml version="1.0"?><ListBucketResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/">${items.join("")}${next}</ListBucketResult>`);
  });
}
