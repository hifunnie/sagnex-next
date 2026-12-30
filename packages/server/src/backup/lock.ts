import { createCipheriv, createDecipheriv, randomBytes, scrypt } from "node:crypto";
import { promisify } from "node:util";
import { gunzipSync, gzipSync } from "node:zlib";
import { Refusal } from "@sagnex/domain";
import { z } from "zod";

const FORMAT = "sagnex-locked";
const VERSION = 1;
const CIPHER = "aes-256-gcm";
const KEY_BYTES = 32;
const SALT_BYTES = 16;
const IV_BYTES = 12;
/** 从密码算密钥要多费劲。写在文件里，以后调高了，旧文件照样能打开。 */
const COST = 2 ** 16;
const MAX_COST = 2 ** 18;
const BLOCK = 8;
/** 解开以后最多多大，防止坏文件占满内存 */
const MAX_BYTES = 200 * 1024 * 1024;

const base64 = z.string().transform((text) => Buffer.from(text, "base64"));
const fileSchema = z.object({
  format: z.literal(FORMAT),
  version: z.int(),
  cost: z.int().min(2).max(MAX_COST),
  salt: base64,
  iv: base64,
  tag: base64,
  data: base64,
});

/** 从备份密码算出来的钥匙。自动备份时没人输入密码，所以本机存着它，不存密码本身。 */
export interface LockKey {
  salt: string;
  cost: number;
  key: string;
}

const derive = promisify<string, Buffer, number, { N: number; r: number; p: number; maxmem: number }, Buffer>(scrypt);
const keyFrom = (password: string, salt: Buffer, cost: number) =>
  derive(password.normalize("NFC"), salt, KEY_BYTES, { N: cost, r: BLOCK, p: 1, maxmem: 256 * cost * BLOCK });

export async function makeKey(password: string): Promise<LockKey> {
  const salt = randomBytes(SALT_BYTES);
  return { salt: salt.toString("base64"), cost: COST, key: (await keyFrom(password, salt, COST)).toString("base64") };
}

/** 文件开头的内容也一起防改动。 */
const headOf = (cost: number, salt: string) => Buffer.from(`${FORMAT}/${VERSION}/${cost}/${salt}`);

/** 加密一份备份。文件里带着算法需要的参数，换台电脑只要有密码就能打开（备份-21）。 */
export function lock(text: string, { salt, cost, key }: LockKey): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(CIPHER, Buffer.from(key, "base64"), iv).setAAD(headOf(cost, salt));
  const data = Buffer.concat([cipher.update(gzipSync(text)), cipher.final()]);
  const parts = { iv: iv.toString("base64"), tag: cipher.getAuthTag().toString("base64"), data: data.toString("base64") };
  return JSON.stringify({ format: FORMAT, version: VERSION, cost, salt, ...parts });
}

export const isLocked = (text: string) => text.startsWith(`{"format":"${FORMAT}"`);

function readFile(text: string) {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Refusal("这份加密的备份不完整，打不开。");
  }
  const parsed = fileSchema.safeParse(raw);
  if (!parsed.success) throw new Refusal("这份加密的备份不完整，打不开。");
  if (parsed.data.version > VERSION) throw new Refusal("这份备份来自更新的版本，请先更新程序再恢复。");
  return parsed.data;
}

/** 用密码或本机存的钥匙打开。打不开时返回 null：密码不对，或者文件被改过（备份-22）。 */
export async function unlock(text: string, by: string | LockKey): Promise<string | null> {
  const { cost, salt, iv, tag, data } = readFile(text);
  try {
    const key = typeof by === "string" ? await keyFrom(by, salt, cost) : Buffer.from(by.key, "base64");
    const decipher = createDecipheriv(CIPHER, key, iv, { authTagLength: 16 }).setAAD(headOf(cost, salt.toString("base64"))).setAuthTag(tag);
    const plain = Buffer.concat([decipher.update(data), decipher.final()]);
    return gunzipSync(plain, { maxOutputLength: MAX_BYTES }).toString("utf8");
  } catch {
    return null;
  }
}
