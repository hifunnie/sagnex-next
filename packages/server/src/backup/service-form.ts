import { isHidden, MIN_BACKUP_PASSWORD, Refusal, type ServiceField } from "@sagnex/domain";
import type { SavedService } from "./service-store.ts";

type Values = Readonly<Record<string, string>>;

/** 备份-26、备份-47：改了地址，保存的密码不能接着用，免得发到新地址；改了别的必填项，原来的登录就对不上了。 */
function stillGood(fields: readonly ServiceField[], values: Values, before: SavedService): (field: ServiceField) => boolean {
  const changed = (field: ServiceField) => {
    const typed = values[field.id]?.trim() ?? "";
    return typed !== before.values[field.id] && !(isHidden(field.kind) && typed === "");
  };
  const moved = fields.some((field) => field.kind === "address" && changed(field));
  const redone = fields.some((field) => field.kind !== "login" && field.required && changed(field));
  return ({ kind }) => !moved && !(kind === "login" && redone);
}

function missingText(missing: readonly ServiceField[], before: SavedService | undefined): string {
  const names = missing.map((field) => field.label).join("、");
  if (before && missing.every(({ kind }) => kind === "login")) return "改了上面填的内容，要重新登录。";
  return before && missing.every(({ kind }) => isHidden(kind)) ? `改了地址，要重新填写${names}。` : `还没有填：${names}。`;
}

/** 核对填的内容，只留这种服务认识的项。密码和登录空着，表示用以前保存的。tokenOf 用登录的编号换凭证。 */
export function filledIn(fields: readonly ServiceField[], values: Values, before: SavedService | undefined, tokenOf: (login: string) => string): SavedService["values"] {
  const good = before && stillGood(fields, values, before);
  const entries = fields.map((field) => {
    // 密码也去掉两头的空格：复制密钥时常常会带上。
    const typed = (values[field.id] ?? "").trim();
    if (!isHidden(field.kind)) return [field, typed] as const;
    if (typed) return [field, field.kind === "login" ? tokenOf(typed) : typed] as const;
    return [field, good?.(field) ? (before?.values[field.id] ?? "") : ""] as const;
  });
  const missing = entries.filter(([field, value]) => field.required && !value).map(([field]) => field);
  if (missing.length > 0) throw new Refusal(missingText(missing, before));
  return Object.fromEntries(entries.map(([field, value]) => [field.id, value]));
}

export function checkedPassword(password: string | null): string {
  if (!password || password.length < MIN_BACKUP_PASSWORD) throw new Refusal(`先设一个备份密码，至少 ${MIN_BACKUP_PASSWORD} 个字。`);
  return password;
}
