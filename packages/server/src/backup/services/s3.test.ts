import { expect, it, onTestFinished } from "vitest";
import { S3_KEYS, startS3 } from "./fakes.ts";
import { bucketUrl, s3Service } from "./s3.ts";
import { queryOf, sign } from "./s3-sign.ts";

/** AWS 官方文档里公开的示例，用来确认签名和真的服务算得一样。 */
const EXAMPLE = { keyId: "AKIAIOSFODNN7EXAMPLE", secret: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY", region: "us-east-1" };
const AT = new Date("2013-05-24T00:00:00Z");
const signatureOf = (url: string, headers = {}) =>
  sign({ method: "GET", url: new URL(url), body: Buffer.alloc(0), headers }, EXAMPLE, AT).authorization.split("Signature=")[1];

it("签名和 AWS 官方文档的示例一致", () => {
  const host = "https://examplebucket.s3.amazonaws.com";
  expect(signatureOf(`${host}/test.txt`, { range: "bytes=0-9" })).toBe("f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41");
  expect(signatureOf(`${host}/?${queryOf({ prefix: "J", "max-keys": "2" })}`)).toBe("34b48302e7b5fa45bde8084f4b7868a86f0a534bc59db6670ed5711ef69dc6f7");
});

it("存储桶名写在地址最前面，或写在路径里", () => {
  const url = "https://s3.oss-cn-hangzhou.aliyuncs.com";
  expect(bucketUrl({ url, bucket: "my-bucket", hosted: "on" }).href).toBe("https://my-bucket.s3.oss-cn-hangzhou.aliyuncs.com/");
  expect(bucketUrl({ url: "https://my-bucket.cos.example.com", bucket: "my-bucket", hosted: "on" }).href).toBe("https://my-bucket.cos.example.com/");
  expect(bucketUrl({ url: "http://192.168.1.5:9000", bucket: "my-bucket", hosted: "" }).href).toBe("http://192.168.1.5:9000/my-bucket/");
  expect(() => bucketUrl({ url, bucket: "evil.example/", hosted: "on" })).toThrow("存储桶名称");
});

it("各种没成功的原因都分得清，密钥不会传出去", async () => {
  const server = await startS3();
  onTestFinished(server.close);
  const signal = new AbortController().signal;
  const put = (change = {}) =>
    s3Service.open({ url: server.url, bucket: "my-bucket", folder: "", hosted: "", ...S3_KEYS, ...change }, "").put("a", Buffer.from("1"), signal);
  await put();
  await expect(put({ secret: "错的" })).rejects.toThrow("密钥不对");
  await expect(put({ bucket: "other-bucket" })).rejects.toThrow("没有这个存储桶");
  expect(JSON.stringify(server.asked)).not.toContain(S3_KEYS.secret);
  const place = s3Service.open({ url: server.url, bucket: "my-bucket", folder: "", hosted: "", ...S3_KEYS }, "");
  for (const [status, reason] of [[301, "wrong"], [403, "wrong"], [503, "unreachable"], [507, "full"], [400, "other"]] as const) {
    server.answer = { status };
    await expect(put(), String(status)).rejects.toMatchObject({ reason });
  }
  server.answer = { status: 200, body: "<html></html>" };
  await expect(place.list(signal)).rejects.toThrow("不是 S3");
});
