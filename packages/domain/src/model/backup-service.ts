import { z } from "./zod.ts";

/** address 是网址，改了要重新填密码；secret 保存后不再显示；switch 的值是 "on" 或空。 */
export type FieldKind = "text" | "address" | "secret" | "switch";

/** 一种备份服务要用户填的一项。 */
export interface ServiceField {
  id: string;
  label: string;
  kind: FieldKind;
  required: boolean;
  initial: string;
  /** 输入框里的示例 */
  example?: string;
  /** 输入框下面的说明 */
  about?: string;
}

/** 一种备份服务的自我介绍。设置界面照着它显示（备份-4）。 */
export interface ServiceKindInfo {
  id: string;
  name: string;
  about: string;
  online: boolean;
  fields: readonly ServiceField[];
}

/** 没成功的原因，决定要不要自动重试。 */
export type ServiceReason = "wrong" | "unreachable" | "full" | "other";

/** 给界面看的一个服务。密码只说明存没存过（备份-25）。 */
export interface ServiceView {
  id: string;
  kind: string;
  name: string;
  enabled: boolean;
  encrypted: boolean;
  values: Record<string, string>;
  savedSecrets: readonly string[];
  busy: boolean;
  lastSuccess: string | null;
  problem: { reason: ServiceReason; text: string } | null;
  retryAt: string | null;
}

export interface BackupServices {
  kinds: readonly ServiceKindInfo[];
  services: readonly ServiceView[];
  hasPassword: boolean;
  /** 需要用户来看一下：一直不成功、填得不对，或设置读不出来（设置-7） */
  attention: boolean;
  /** 以前的设置读不出来，已放在一边 */
  lost: boolean;
}

/** 本机的自动备份，在恢复时和各个服务并列。 */
export const LOCAL_BACKUPS = "local";

/** 可以用来恢复的一份备份。 */
export interface StoredBackup {
  name: string;
  savedAt: string;
  own: boolean;
  encrypted: boolean;
}

/** 打开一份备份的结果。locked：本机的密码打不开，要问用户。 */
export type OpenedBackup = { text: string } | { locked: true };

export const MIN_BACKUP_PASSWORD = 8;
const MAX_TEXT = 1000;
const text = z.string().max(MAX_TEXT);
const newPassword = text.min(MIN_BACKUP_PASSWORD);

export const saveServiceSchema = z.strictObject({
  /** 新加时为 null */
  id: z.string().nullable(),
  kind: z.string(),
  name: z.string().trim().min(1).max(40),
  encrypted: z.boolean(),
  values: z.record(z.string(), text),
  /** 第一次启用加密时设的备份密码 */
  password: newPassword.nullable(),
});
export type SaveService = z.infer<typeof saveServiceSchema>;

export const servicePasswordSchema = z.strictObject({ password: newPassword });
export const serviceSwitchSchema = z.strictObject({ on: z.boolean() });
export const pickBackupSchema = z.strictObject({ name: z.string(), password: text.nullable() });
export const openBackupSchema = z.strictObject({ text: z.string(), password: text.nullable() });
