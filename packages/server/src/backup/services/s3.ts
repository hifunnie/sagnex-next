import { ask, bodyOf, bytesOf, checkedAddress, folderParts, problemOf, siteAnd, tagsIn, textsIn } from "./online.ts";
import { encode, queryOf, sign } from "./s3-sign.ts";
import { type Place, type ServiceKind, ServiceProblem, type StoredFile, type Values } from "./service.ts";

const BUCKET = /^[a-z\d][a-z\d.-]{1,61}[a-z\d]$/;
const ON = "on";

/** 对方写明的原因，比状态码更准。不认识的看状态码。 */
const CODES: Readonly<Record<string, ServiceProblem>> = {
  InvalidAccessKeyId: new ServiceProblem("wrong", "密钥 ID 不对"),
  SignatureDoesNotMatch: new ServiceProblem("wrong", "密钥不对"),
  AuthorizationHeaderMalformed: new ServiceProblem("wrong", "区域不对"),
  NoSuchBucket: new ServiceProblem("wrong", "没有这个存储桶，要先在对方网站建好"),
  PermanentRedirect: new ServiceProblem("wrong", "服务地址或区域和存储桶对不上"),
  AccessDenied: new ServiceProblem("wrong", "这对密钥没有读写这个存储桶的权限"),
  RequestTimeTooSkewed: new ServiceProblem("wrong", "这台电脑的时间不准，请先校准"),
  QuotaExceeded: new ServiceProblem("full", "那边的空间不够了"),
};

async function failure(res: Response): Promise<ServiceProblem> {
  const [code = ""] = textsIn(await bodyOf(res), "Code");
  return CODES[code] ?? problemOf(res.status);
}

/** 存储桶的网址。多数服务把桶名写在最前面，自己搭的写在路径里。 */
export function bucketUrl({ url = "", bucket = "", hosted = "" }: Values): URL {
  if (!BUCKET.test(bucket)) throw new ServiceProblem("wrong", "存储桶名称只能有小写字母、数字、横线和点");
  const base = checkedAddress(url);
  if (hosted !== ON) return new URL(`${bucket}/`, base);
  // 有的网站给出的地址已经带着桶名。
  if (!base.hostname.startsWith(`${bucket}.`)) base.host = `${bucket}.${base.host}`;
  return base;
}

function openS3(values: Values): Place {
  const { region = "", keyId = "", secret = "", folder = "" } = values;
  const base = bucketUrl(values);
  const parts = folderParts(folder).map(decodeURIComponent);
  const prefix = parts.map((part) => `${part}/`).join("");
  const send = (method: string, key: string, signal: AbortSignal, { body = Buffer.alloc(0), query = {} }: { body?: Buffer; query?: Record<string, string> } = {}) => {
    const url = new URL(base);
    url.pathname += key.split("/").map(encode).join("/");
    url.search = queryOf(query);
    const headers = sign({ method, url, body }, { keyId, secret, region }, new Date());
    return ask(url, { method, headers, signal, ...(method === "PUT" && { body: Buffer.from(body) }) });
  };

  return {
    // 对象存储本来就是存完才出现，不用先存成别的名字。
    put: async (name, content, signal) => {
      const res = await send("PUT", prefix + name, signal, { body: content });
      if (!res.ok) throw await failure(res);
      await bodyOf(res);
    },
    list: async (signal) => {
      const files: StoredFile[] = [];
      let next: string | undefined;
      do {
        const query = { "list-type": "2", delimiter: "/", prefix, ...(next && { "continuation-token": next }) };
        const res = await send("GET", "", signal, { query });
        if (!res.ok) throw await failure(res);
        const xml = await bodyOf(res);
        if (tagsIn(xml, "ListBucketResult").length === 0) throw new ServiceProblem("wrong", "这个地址不是 S3 兼容存储，请核对地址");
        const found = tagsIn(xml, "Contents").map((item) => ({ name: (textsIn(item, "Key")[0] ?? "").slice(prefix.length), bytes: bytesOf(textsIn(item, "Size")[0]) }));
        files.push(...found.filter(({ name }) => name !== ""));
        next = textsIn(xml, "NextContinuationToken")[0];
      } while (next);
      return files;
    },
    get: async (name, signal) => {
      const res = await send("GET", prefix + name, signal);
      if (res.ok) return Buffer.from(await res.arrayBuffer());
      throw res.status === 404 ? new ServiceProblem("other", "那边找不到这份备份") : await failure(res);
    },
    remove: async (name, signal) => {
      const res = await send("DELETE", prefix + name, signal);
      if (!res.ok && res.status !== 404) throw await failure(res);
      await bodyOf(res);
    },
  };
}

export const s3Service: ServiceKind = {
  id: "s3",
  name: "S3 兼容存储",
  about: "阿里云 OSS、腾讯云 COS、Cloudflare R2、MinIO 等",
  online: true,
  fields: [
    { id: "url", label: "服务地址", kind: "address", required: true, initial: "", example: "https://s3.oss-cn-hangzhou.aliyuncs.com", about: "对方文档里叫 Endpoint。阿里云要用以 s3. 开头的那个" },
    { id: "region", label: "区域", kind: "text", required: true, initial: "", example: "cn-hangzhou", about: "对方文档里叫 Region。Cloudflare R2 填 auto" },
    { id: "bucket", label: "存储桶", kind: "text", required: true, initial: "", about: "要先在对方网站建好，设为私有。腾讯云的名称要带上最后的数字" },
    { id: "keyId", label: "密钥 ID", kind: "text", required: true, initial: "", about: "对方文档里叫 Access Key ID 或 SecretId" },
    { id: "secret", label: "密钥", kind: "secret", required: true, initial: "", about: "建议单独建一对，只允许读写这个存储桶" },
    { id: "folder", label: "文件夹", kind: "text", required: false, initial: "Sagnex" },
    { id: "hosted", label: "地址里带存储桶名", kind: "switch", required: false, initial: ON, about: "多数服务要打开。自己搭的 MinIO 一般要关掉" },
  ],
  placeOf: ({ url = "", bucket = "", folder = "" }) => siteAnd(url, bucket, folder),
  open: openS3,
};
