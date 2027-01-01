import { mkdirSync } from "node:fs";
import path from "node:path";
import { type BackupServices, isHidden, LOCAL_BACKUPS, Refusal, type ServiceKindInfo, type ServiceReason, type ServiceView } from "@sagnex/domain";
import * as putget from "putget";
import type { Viewer } from "./deliver.ts";
import { LOCAL_NAMING, sentNaming } from "./names.ts";
import { nextAfter, type Retry } from "./schedule.ts";
import type { SavedService, ServiceStore } from "./service-store.ts";

/** 存取文件的那一层。测试时换成假的。 */
export type Remote = Pick<typeof putget, "listServices" | "openStore" | "placeOf" | "startLogin">;
/** 没写文件夹时放在哪里 */
const DEFAULT_FOLDER = "Sagnex";

export interface ServiceProblem {
  reason: ServiceReason;
  message: string;
  /** 意外的错误，只用来记日志 */
  cause?: unknown;
}

export const problemOf = (error: unknown): ServiceProblem => {
  // “没有这个文件”不单独算一种：旧版读不懂，处理也和“其他”一样。
  if (error instanceof putget.StoreProblem) return { reason: error.reason === "missing" ? "other" : error.reason, message: error.message, cause: error.cause };
  // 不把原文给出去：里面可能带着地址和密码（备份-27）。原来的错误只用来记日志。
  return { reason: "other", message: "出了意外的问题", cause: error };
};

/** 没成功的，换成给用户看的说明。 */
export async function explained<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof Refusal) throw error;
    const { message, cause } = problemOf(error);
    throw new Refusal(`${message}。`, { cause });
  }
}

export interface BookOptions {
  store: ServiceStore;
  dataFolder: string;
  remote?: Remote;
  onChange: () => void;
}

/** 过一会儿会自动再试的原因 */
const RETRIED: readonly ServiceReason[] = ["unreachable", "other"];

/** 现在的情况：是不是正在备份，什么时候再试。 */
export interface Moment {
  busy: boolean;
  retry: Retry | undefined;
}

/** 保存着的全部备份服务，“这台电脑”总在最前面：查找、修改、打开，以及给界面看的样子。 */
export class ServiceBook {
  readonly #options: BookOptions;
  readonly #remote: Remote;
  readonly #kinds: readonly ServiceKindInfo[];

  constructor(options: BookOptions) {
    this.#options = options;
    this.#remote = options.remote ?? putget;
    this.#kinds = this.#remote.listServices(DEFAULT_FOLDER);
  }

  get config() {
    return this.#options.store.get();
  }

  get services(): readonly SavedService[] {
    const { local, services } = this.config;
    return [{ ...local, id: LOCAL_BACKUPS, kind: LOCAL_BACKUPS, name: "这台电脑", enabled: true, encrypted: false, values: {} }, ...services];
  }

  get #localFolder(): string {
    return path.join(this.#options.dataFolder, "backups");
  }

  find(id: string): SavedService {
    const service = this.services.find((other) => other.id === id);
    if (!service) throw new Refusal("这个备份服务已经移除了。");
    return service;
  }

  change(change: Partial<ReturnType<ServiceStore["get"]>>): void {
    this.#options.store.set({ ...this.config, ...change });
    this.#options.onChange();
  }

  update(id: string, change: Partial<SavedService>): void {
    if (id === LOCAL_BACKUPS) return this.change({ local: { ...this.config.local, ...change } });
    this.change({ services: this.config.services.map((service) => (service.id === id ? { ...service, ...change } : service)) });
  }

  kindOf(id: string): ServiceKindInfo {
    const kind = this.#kinds.find((other) => other.id === id);
    if (!kind) throw new Refusal("这个程序不认识这种备份服务。");
    return kind;
  }

  open({ kind, values }: Pick<SavedService, "kind" | "values">): putget.Store {
    if (kind !== LOCAL_BACKUPS) return this.#remote.openStore(this.kindOf(kind).id, values, { forbiddenFolder: this.#options.dataFolder });
    mkdirSync(this.#localFolder, { recursive: true, mode: 0o700 });
    return putget.openStore("folder", { folder: this.#localFolder });
  }

  login = (kind: string, values: putget.Values, signal: AbortSignal) => this.#remote.startLogin(kind, values, signal);

  viewer(id: string): Viewer {
    return { naming: id === LOCAL_BACKUPS ? LOCAL_NAMING : sentNaming(this.config.device), pinned: this.find(id).pinned };
  }

  view(momentOf: (id: string) => Moment): BackupServices {
    const { store } = this.#options;
    const lost = store.lost && this.config.services.length === 0;
    return {
      kinds: this.#kinds,
      services: this.services.map((service) => this.#viewOf(service, momentOf(service.id))),
      hasPassword: this.config.key !== null,
      attention: lost || this.services.some(needsLook),
      lost,
    };
  }

  #viewOf(service: SavedService, { busy, retry }: Moment): ServiceView {
    const { id, kind, name, enabled, encrypted, rules, values, lastSuccess, skipped, stock, problem } = service;
    const known = this.#kinds.find((other) => other.id === kind);
    const isSecret = (field: string) => !known?.fields.some((other) => other.id === field && !isHidden(other.kind));
    return {
      id, kind, name, enabled, encrypted, rules, lastSuccess, skipped, stock, busy,
      place: kind === LOCAL_BACKUPS ? this.#localFolder : known ? this.#remote.placeOf(kind, values) : "",
      values: Object.fromEntries(Object.entries(values).filter(([field]) => !isSecret(field))),
      savedSecrets: Object.keys(values).filter((field) => isSecret(field) && values[field] !== ""),
      problem: problem && { reason: problem.reason, text: problem.text },
      ...upcoming(service, retry),
    };
  }
}

/** 下次什么时候自动备份；没成功的，什么时候再试。 */
function upcoming({ enabled, rules: { every }, problem, lastSuccess }: SavedService, retry: Retry | undefined): Pick<ServiceView, "nextAt" | "retryAt"> {
  if (!enabled || every === "manual") return { nextAt: null, retryAt: null };
  if (problem) return { nextAt: null, retryAt: retry && RETRIED.includes(problem.reason) ? new Date(retry.at).toISOString() : null };
  return { nextAt: lastSuccess === null ? null : (nextAfter(every, new Date(lastSuccess))?.toISOString() ?? null), retryAt: null };
}

/** 设置-7：填得不对，或者连续几天没成功，要用户来看一下。 */
function needsLook({ enabled, problem, rules: { remindDays }, failedDays }: SavedService): boolean {
  if (!enabled || !problem || remindDays === null) return false;
  return problem.reason === "wrong" || failedDays.length >= remindDays;
}
