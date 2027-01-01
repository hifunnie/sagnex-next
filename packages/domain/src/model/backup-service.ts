import { z } from "./zod.ts";

/** address 是网址，改了要重新填密码；secret 保存后不再显示；switch 的值是 "on" 或空；login 填的是登录的编号，凭证不给界面。 */
export type FieldKind = "text" | "address" | "secret" | "switch" | "login";
/** 保存后不再显示的（备份-25、备份-46）。 */
export const isHidden = (kind: FieldKind) => kind === "secret" || kind === "login";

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

export const BACKUP_EVERY = ["hour", "six-hours", "day", "week", "manual"] as const;
export type BackupEvery = (typeof BACKUP_EVERY)[number];
export const KEEP_DAYS = [7, 30, 90, 365, null] as const;
export const KEEP_AT_LEAST = [3, 5, 10] as const;
export const MAX_MB = [null, 10, 100, 1000] as const;
export const REMIND_DAYS = [1, 3, 7, null] as const;

/** 一个服务自己的备份规则（备份-34）。加密单独存，因为它还关系到备份密码。 */
export const backupRulesSchema = z.strictObject({
  every: z.enum(BACKUP_EVERY),
  /** 内容没变就跳过 */
  skipSame: z.boolean(),
  /** 留多少天，null 是一直留着 */
  keepDays: z.literal(KEEP_DAYS),
  keepAtLeast: z.literal(KEEP_AT_LEAST),
  /** 最多占多少 MB，null 是不限 */
  maxMb: z.literal(MAX_MB),
  /** 连续几天没成功就提醒，null 是不提醒 */
  remindDays: z.literal(REMIND_DAYS),
});
export type BackupRules = z.infer<typeof backupRulesSchema>;
export const DEFAULT_BACKUP_RULES: BackupRules = { every: "day", skipSame: true, keepDays: 30, keepAtLeast: 5, maxMb: null, remindDays: 3 };

/** 那边现在有多少备份。对方没说大小时，bytes 是 null。 */
export interface BackupStock {
  count: number;
  bytes: number | null;
}

/** 给界面看的一个服务。密码只说明存没存过（备份-25）。 */
export interface ServiceView {
  id: string;
  kind: string;
  name: string;
  /** 存在哪里，一句话 */
  place: string;
  enabled: boolean;
  encrypted: boolean;
  rules: BackupRules;
  values: Record<string, string>;
  savedSecrets: readonly string[];
  busy: boolean;
  lastSuccess: string | null;
  /** 上次看过，内容没变，所以没有再存 */
  skipped: boolean;
  /** 下次什么时候自动备份，不会自动备份时为 null */
  nextAt: string | null;
  /** 还没看过那边有什么时为 null */
  stock: BackupStock | null;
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

/** “这台电脑”，和各个备份服务并列，总在最前面（备份-42）。 */
export const LOCAL_BACKUPS = "local";

/** 可以用来恢复的一份备份。 */
export interface StoredBackup {
  name: string;
  savedAt: string;
  own: boolean;
  encrypted: boolean;
  bytes: number | null;
  /** 标成了“一直保留”（备份-40） */
  pinned: boolean;
  /** 恢复前或更新前存的，不自动清理（备份-44）；平时的自动备份和手动备份是 null */
  reason: "restore" | "update" | null;
}

/** 打开一份备份的结果。locked：本机的密码打不开，要问用户。 */
export type OpenedBackup = { text: string } | { locked: true };

export const MIN_BACKUP_PASSWORD = 8;
const MAX_TEXT = 1000;
const text = z.string().max(MAX_TEXT);
const newPassword = text.min(MIN_BACKUP_PASSWORD);

const connection = { name: z.string().trim().min(1).max(40), values: z.record(z.string(), text) };
const protection = {
  encrypted: z.boolean(),
  rules: backupRulesSchema,
  /** 第一次启用加密时设的备份密码 */
  password: newPassword.nullable(),
};
export const addServiceSchema = z.strictObject({ kind: z.string(), ...connection, ...protection });
export type AddService = z.infer<typeof addServiceSchema>;
export const editServiceSchema = z.strictObject(connection);
export type EditService = z.infer<typeof editServiceSchema>;
export const serviceRulesSchema = z.strictObject(protection);
export type ServiceRules = z.infer<typeof serviceRulesSchema>;

/** 开始登录。service：修改哪个服务，密码空着就用它保存的 */
export const startLoginSchema = z.strictObject({ kind: z.string(), values: connection.values, service: z.string().nullable() });
export type StartLogin = z.infer<typeof startLoginSchema>;
/** 请用户打开 url，输入 code，点同意。 */
export interface LoginOffer {
  id: string;
  url: string;
  code: string;
}
export type LoginState = { state: "waiting" | "done" } | { state: "failed"; text: string };

export const servicePasswordSchema = z.strictObject({ password: newPassword });
export const serviceSwitchSchema = z.strictObject({ on: z.boolean() });
export const pickBackupSchema = z.strictObject({ name: z.string(), password: text.nullable() });
export const openBackupSchema = z.strictObject({ text: z.string(), password: text.nullable() });
export const pinBackupSchema = z.strictObject({ name: z.string(), on: z.boolean() });
const MAX_NAMES = 10_000;
export const deleteBackupsSchema = z.strictObject({ names: z.array(z.string()).min(1).max(MAX_NAMES) });
