import { MIN_BACKUP_PASSWORD, Refusal, type SaveService, type ServiceField } from "@sagnex/domain";
import type { SavedService } from "./service-store.ts";

/** 备份-26：改了地址，原来保存的密码就不能接着用，免得发到新地址。 */
function keptSecrets(fields: readonly ServiceField[], values: SaveService["values"], before: SavedService | undefined): SavedService["values"] {
  if (!before) return {};
  const moved = fields.some((field) => field.kind === "address" && values[field.id]?.trim() !== before.values[field.id]);
  return moved ? {} : before.values;
}

/** 核对填的内容，只留这种服务认识的项。密码空着表示用以前保存的。 */
export function filledIn(fields: readonly ServiceField[], input: SaveService, before: SavedService | undefined): SavedService["values"] {
  const kept = keptSecrets(fields, input.values, before);
  const entries = fields.map((field) => {
    // 密码也去掉两头的空格：复制密钥时常常会带上。
    const typed = (input.values[field.id] ?? "").trim();
    return [field, field.kind === "secret" ? typed || (kept[field.id] ?? "") : typed] as const;
  });
  const missing = entries.filter(([field, value]) => field.required && !value).map(([field]) => field);
  if (missing.length > 0) {
    const names = missing.map((field) => field.label).join("、");
    throw new Refusal(before && missing.every((field) => field.kind === "secret") ? `改了地址，要重新填写${names}。` : `还没有填：${names}。`);
  }
  return Object.fromEntries(entries.map(([field, value]) => [field.id, value]));
}

export function checkedPassword(password: string | null): string {
  if (!password || password.length < MIN_BACKUP_PASSWORD) throw new Refusal(`先设一个备份密码，至少 ${MIN_BACKUP_PASSWORD} 个字。`);
  return password;
}
