import { createHash, createHmac } from "node:crypto";

export interface S3Keys {
  keyId: string;
  secret: string;
  region: string;
}

const sha256 = (content: string | Buffer) => createHash("sha256").update(content).digest("hex");
const hmac = (key: string | Buffer, text: string) => createHmac("sha256", key).update(text).digest();

/** 签名要求的网址编码，比 encodeURIComponent 多编几个字。 */
export const encode = (text: string) => encodeURIComponent(text).replace(/[!'()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);

/** 网址里 ? 后面的部分，按签名要求排好。 */
export const queryOf = (values: Readonly<Record<string, string>>) =>
  Object.entries(values)
    .map(([key, value]) => `${encode(key)}=${encode(value)}`)
    .toSorted()
    .join("&");

/** 给请求签名（AWS Signature Version 4），返回要带上的内容。密钥本身不会传出去。 */
export function sign(request: { method: string; url: URL; body: Buffer; headers?: Record<string, string> }, { keyId, secret, region }: S3Keys, now: Date) {
  const time = now.toISOString().replace(/[-:]|\.\d{3}/g, "");
  const day = time.slice(0, 8);
  const hash = sha256(request.body);
  const headers: Record<string, string> = { ...request.headers, "x-amz-content-sha256": hash, "x-amz-date": time };
  const all = Object.entries({ ...headers, host: request.url.host }).toSorted(([a], [b]) => (a < b ? -1 : 1));
  const names = all.map(([name]) => name).join(";");
  const lines = all.map(([name, value]) => `${name}:${value}\n`).join("");
  const canonical = [request.method, request.url.pathname, request.url.search.slice(1), lines, names, hash].join("\n");
  const scope = `${day}/${region}/s3/aws4_request`;
  const key = ["s3", "aws4_request"].reduce<Buffer>(hmac, hmac(hmac(`AWS4${secret}`, day), region));
  const signature = hmac(key, `AWS4-HMAC-SHA256\n${time}\n${scope}\n${sha256(canonical)}`).toString("hex");
  return { ...headers, authorization: `AWS4-HMAC-SHA256 Credential=${keyId}/${scope}, SignedHeaders=${names}, Signature=${signature}` };
}
