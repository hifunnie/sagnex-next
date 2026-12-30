import type { DatabaseSync } from "node:sqlite";
import { savedSettingsSchema, type Settings } from "@sagnex/domain";

export function readSettings(db: DatabaseSync): Settings {
  const rows = db.prepare("SELECT key, value FROM settings").all();
  return savedSettingsSchema.parse(Object.fromEntries(rows.map(({ key, value }) => [String(key), JSON.parse(String(value))])));
}

export function writeSettings(db: DatabaseSync, settings: Settings): void {
  const save = db.prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value");
  for (const [key, value] of Object.entries(settings)) save.run(key, JSON.stringify(value));
}
