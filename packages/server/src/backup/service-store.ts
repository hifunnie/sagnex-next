import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { backupRulesSchema, DEFAULT_BACKUP_RULES } from "@sagnex/domain";
import { z } from "zod";
import { stampOf } from "../storage/stamp.ts";

const FILE = "backup-services.json";
const VERSION = 1;

/** 一处备份的规则，和到现在为止的情况。 */
const progress = {
  lastSuccess: z.iso.datetime().nullable().default(null),
  problem: z.object({ reason: z.enum(["wrong", "unreachable", "full", "other"]), text: z.string(), at: z.iso.datetime() }).nullable().default(null),
  /** 试过但都没成功的日子，成功后清空 */
  failedDays: z.array(z.string()).default([]),
  // 下面是 1.2.0 加的，都有默认值，这样 1.1.0 存的也能读。
  rules: backupRulesSchema.default(DEFAULT_BACKUP_RULES),
  /** 上次存出去的是哪一份，和它内容的校验码，用来判断变没变（备份-35） */
  last: z.object({ name: z.string(), digest: z.string() }).nullable().default(null),
  /** 上次看过，内容没变，所以没有再存 */
  skipped: z.boolean().default(false),
  /** “一直保留”的文件名（备份-40） */
  pinned: z.array(z.string()).default([]),
  stock: z.object({ count: z.int(), bytes: z.number().nullable() }).nullable().default(null),
};
const serviceSchema = z.object({
  id: z.string(),
  kind: z.string(),
  name: z.string(),
  enabled: z.boolean(),
  encrypted: z.boolean(),
  values: z.record(z.string(), z.string()),
  ...progress,
});
const localSchema = z.object(progress);
const configSchema = z.object({
  version: z.literal(VERSION),
  /** 这台电脑的随机编号，写在备份的文件名里（备份-18） */
  device: z.string().regex(/^[0-9a-f]{6}$/),
  key: z.object({ salt: z.string(), cost: z.int(), key: z.string() }).nullable(),
  services: z.array(serviceSchema),
  /** 这台电脑上的自动备份，1.3.0 加的 */
  local: localSchema.default(() => localSchema.parse({})),
});

export type SavedService = z.infer<typeof serviceSchema>;
export type ServiceConfig = z.infer<typeof configSchema>;

const DEVICE_BYTES = 3;
const fresh = (): ServiceConfig => ({ version: VERSION, device: randomBytes(DEVICE_BYTES).toString("hex"), key: null, services: [], local: localSchema.parse({}) });

export interface ServiceStore {
  get: () => ServiceConfig;
  set: (config: ServiceConfig) => void;
  /** 以前的设置读不出来，已改名放在一边 */
  lost: boolean;
}

/** 备份-24：服务的设置和密码单独存一个文件，只有自己能读写，不进数据库和备份。 */
export function openServiceStore(folder: string): ServiceStore {
  const file = path.join(folder, FILE);
  let config = fresh();
  let lost = false;
  if (existsSync(file)) {
    try {
      config = configSchema.parse(JSON.parse(readFileSync(file, "utf8")));
    } catch {
      // 不能覆盖掉：里面可能还有能找回来的内容。
      renameSync(file, path.join(folder, `${stampOf(new Date())}-${FILE}`));
      lost = true;
    }
  }
  const set = (next: ServiceConfig) => {
    const part = `${file}.part`;
    writeFileSync(part, JSON.stringify(next, null, 2), { mode: 0o600 });
    renameSync(part, file);
    config = next;
  };
  return { get: () => config, set, lost };
}
