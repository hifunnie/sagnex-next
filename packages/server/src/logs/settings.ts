import { readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { LOG_DAYS } from "@sagnex/domain";
import { z } from "zod";

const schema = z.object({
  keepDays: z.literal(LOG_DAYS).default(30),
  detailUntil: z.iso.datetime().nullable().default(null),
  /** 上次启动的是哪一版 */
  version: z.string().nullable().default(null),
});
export type LogSettings = z.infer<typeof schema>;

/** 日志自己的设置，不进数据库，所以恢复备份时不变。读不出来就用默认的（日志-10）。 */
export function openLogSettings(dataFolder: string): { get: () => LogSettings; set: (change: Partial<LogSettings>) => void } {
  const file = path.join(dataFolder, "log-settings.json");
  const read = () => {
    try {
      return schema.parse(JSON.parse(readFileSync(file, "utf8")));
    } catch {
      return schema.parse({});
    }
  };
  let settings = read();
  const set = (change: Partial<LogSettings>) => {
    settings = { ...settings, ...change };
    writeFileSync(`${file}.part`, JSON.stringify(settings, null, 2), { mode: 0o600 });
    renameSync(`${file}.part`, file);
  };
  return { get: () => settings, set };
}
