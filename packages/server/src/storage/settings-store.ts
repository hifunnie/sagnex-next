import type { DatabaseSync } from "node:sqlite";
import { DEFAULT_SETTINGS, type Settings, settingsSchema } from "@sagnex/domain";

/** 没存过的设置用默认值。 */
export function readSettings(db: DatabaseSync): Settings {
  const rows = db.prepare("SELECT key, value FROM settings").all();
  const saved = Object.fromEntries(rows.map(({ key, value }) => [String(key), JSON.parse(String(value))]));
  return settingsSchema.parse({ ...DEFAULT_SETTINGS, ...saved });
}

export function writeSettings(db: DatabaseSync, settings: Settings): void {
  const save = db.prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value");
  for (const [key, value] of Object.entries(settings)) save.run(key, JSON.stringify(value));
}
