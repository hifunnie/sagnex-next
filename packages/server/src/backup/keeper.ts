import { randomUUID } from "node:crypto";
import { type BackupServices, LOCAL_BACKUPS, localDay, type OpenedBackup, Refusal, type SaveService, type ServiceView, type StoredBackup } from "@sagnex/domain";
import { backupName, backupsIn, deliver, step, tryOut } from "./deliver.ts";
import { isLocked, lock, makeKey, unlock } from "./lock.ts";
import { isDue, nextRetry, type Retry } from "./schedule.ts";
import { checkedPassword, filledIn } from "./service-form.ts";
import type { SavedService, ServiceStore } from "./service-store.ts";
import { SERVICE_KINDS } from "./services/index.ts";
import { type Place, type ServiceKind, ServiceProblem } from "./services/service.ts";
import type { SavedFile } from "../storage/database.ts";

const MINUTE = 60_000;
/** 设置-7：连续几天没成功才提醒 */
const PATIENCE_DAYS = 3;

export interface KeeperOptions {
  store: ServiceStore;
  dataFolder: string;
  /** 现在的全部内容，写成备份文件 */
  makeBackup: () => string;
  localBackups: () => SavedFile[];
  onChange: () => void;
  kinds?: readonly ServiceKind[];
}

const problemOf = (error: unknown): ServiceProblem => {
  if (error instanceof ServiceProblem) return error;
  // 不把原文给出去：里面可能带着地址和密码（备份-27）。
  console.error("备份服务出错：", error instanceof Error ? error.name : "未知");
  return new ServiceProblem("other", "出了意外的问题");
};

/** 管着全部备份服务：什么时候送、送没送成、怎么取回。 */
export class BackupKeeper {
  readonly #options: KeeperOptions;
  readonly #kinds: readonly ServiceKind[];
  readonly #stop = new AbortController();
  /** 正在备份的，每个服务同一时间只有一次（备份-13） */
  readonly #running = new Map<string, AbortController>();
  readonly #retries = new Map<string, Retry>();

  constructor(options: KeeperOptions) {
    this.#options = options;
    this.#kinds = options.kinds ?? SERVICE_KINDS;
  }

  /** 每分钟看一次有没有该送的（备份-12、备份-15）。返回停下来的方法。 */
  start(): () => void {
    this.runDue();
    const timer = setInterval(() => this.runDue(), MINUTE);
    return () => {
      clearInterval(timer);
      this.#stop.abort();
    };
  }

  runDue(now = new Date()): void {
    for (const service of this.#services) if (!this.#running.has(service.id) && isDue(service, this.#retries.get(service.id), now)) void this.run(service.id, now);
  }

  view(): BackupServices {
    const { store } = this.#options;
    const services = this.#services.map((service) => this.#viewOf(service));
    const failing = this.#services.some(({ enabled, problem, failedDays }) => enabled && problem && (problem.reason === "wrong" || failedDays.length >= PATIENCE_DAYS));
    return {
      kinds: this.#kinds.map(({ id, name, about, online, fields }) => ({ id, name, about, online, fields })),
      services,
      hasPassword: store.get().key !== null,
      attention: failing || (store.lost && services.length === 0),
      lost: store.lost && services.length === 0,
    };
  }

  /** 先试一遍，通过了才保存并启用，然后马上送一次。没通过时什么都不改。 */
  async save(input: SaveService): Promise<void> {
    const { id: oldId, name, encrypted } = input;
    const before = oldId === null ? undefined : this.#find(oldId);
    const { id: kind, ...rest } = this.#kindOf(before?.kind ?? input.kind);
    const values = filledIn(rest.fields, input, before);
    const { store } = this.#options;
    const password = encrypted && !store.get().key ? checkedPassword(input.password) : null;
    await this.#test({ kind, values });
    const key = password === null ? null : await makeKey(password);
    const id = oldId ?? randomUUID();
    const saved: SavedService = { ...(before ?? { lastSuccess: null }), id, kind, name, encrypted, values, enabled: true, problem: null, failedDays: [] };
    this.#cancel(id);
    const config = store.get();
    const services = before ? config.services.map((other) => (other.id === id ? saved : other)) : [...config.services, saved];
    store.set({ ...config, key: config.key ?? key, services });
    void this.run(id);
  }

  async test(id: string): Promise<void> {
    await this.#test(this.#find(id));
  }

  turn(id: string, on: boolean): void {
    this.#cancel(id);
    this.#update(id, { enabled: on, problem: null, failedDays: [] });
    if (on) void this.run(id);
  }

  /** 备份-29：只删本机保存的设置和密码，不动那边已有的备份。 */
  remove(id: string): void {
    this.#cancel(id);
    const { store } = this.#options;
    const config = store.get();
    store.set({ ...config, services: config.services.filter((service) => service.id !== id) });
    this.#options.onChange();
  }

  /** 备份-23：只对以后的备份有效。 */
  async setPassword(password: string): Promise<void> {
    const key = await makeKey(checkedPassword(password));
    const { store } = this.#options;
    store.set({ ...store.get(), key });
    this.#options.onChange();
  }

  /** 送一次。结果记在这个服务上，不抛出错误。正在送时不重复。 */
  async run(id: string, now = new Date()): Promise<void> {
    if (this.#running.has(id)) return;
    const cancel = new AbortController();
    this.#running.set(id, cancel);
    this.#options.onChange();
    try {
      await this.#deliver(this.#find(id), now, AbortSignal.any([cancel.signal, this.#stop.signal]));
      if (!cancel.signal.aborted) this.#succeeded(id, now);
    } catch (error) {
      if (!cancel.signal.aborted && !this.#stop.signal.aborted) this.#failed(id, problemOf(error), now);
    } finally {
      if (this.#running.get(id) === cancel) this.#running.delete(id);
      if (!this.#stop.signal.aborted) this.#options.onChange();
    }
  }

  /** 备份-30：一个来源里的全部备份，新的在前。 */
  async list(id: string): Promise<StoredBackup[]> {
    if (id === LOCAL_BACKUPS) {
      const files = this.#options.localBackups().toReversed();
      return files.map(({ file, savedAt }) => ({ name: file, savedAt: savedAt.toISOString(), own: true, encrypted: false }));
    }
    return this.#asking(id, (place) => backupsIn(place, this.#options.store.get().device, this.#stop.signal));
  }

  /** 取回一份备份。只能取列出来的，这样名称里带路径也没用。 */
  async fetch(id: string, name: string, password: string | null): Promise<OpenedBackup> {
    const gone = new Refusal("这份备份已经不在了，请重新选择。");
    if (id === LOCAL_BACKUPS) {
      const file = this.#options.localBackups().find((saved) => saved.file === name);
      if (!file) throw gone;
      return { text: file.read() };
    }
    const text = await this.#asking(id, async (place) => {
      const listed = await backupsIn(place, this.#options.store.get().device, this.#stop.signal);
      if (!listed.some((backup) => backup.name === name)) throw gone;
      return (await step(this.#stop.signal, (signal) => place.get(name, signal))).toString("utf8");
    });
    return this.open(text, password);
  }

  /** 备份-31：先试本机存的钥匙，打不开再要密码。问到的密码只用这一次。 */
  async open(text: string, password: string | null): Promise<OpenedBackup> {
    if (!isLocked(text)) return { text };
    const { key } = this.#options.store.get();
    const plain = (key && (await unlock(text, key))) ?? (password === null ? null : await unlock(text, password));
    if (plain !== null) return { text: plain };
    if (password === null) return { locked: true };
    throw new Refusal("打不开：密码不对，或者文件被改过。现在的内容没有变。");
  }

  get #services(): readonly SavedService[] {
    return this.#options.store.get().services;
  }

  #find(id: string): SavedService {
    const service = this.#services.find((other) => other.id === id);
    if (!service) throw new Refusal("这个备份服务已经移除了。");
    return service;
  }

  #kindOf(id: string): ServiceKind {
    const kind = this.#kinds.find((other) => other.id === id);
    if (!kind) throw new Refusal("这个程序不认识这种备份服务。");
    return kind;
  }

  #place({ kind, values }: Pick<SavedService, "kind" | "values">): Place {
    return this.#kindOf(kind).open(values, this.#options.dataFolder);
  }

  async #test(service: Pick<SavedService, "kind" | "values">): Promise<void> {
    try {
      await tryOut(this.#place(service), this.#stop.signal);
    } catch (error) {
      throw error instanceof Refusal ? error : new Refusal(`${problemOf(error).message}。`);
    }
  }

  async #asking<T>(id: string, work: (place: Place) => Promise<T>): Promise<T> {
    try {
      return await work(this.#place(this.#find(id)));
    } catch (error) {
      throw error instanceof Refusal ? error : new Refusal(`${problemOf(error).message}。`);
    }
  }

  async #deliver(service: SavedService, now: Date, stop: AbortSignal): Promise<void> {
    const { store, makeBackup } = this.#options;
    const { device, key } = store.get();
    const text = makeBackup();
    if (service.encrypted && !key) throw new ServiceProblem("wrong", "还没有设备份密码");
    const content = service.encrypted && key ? lock(text, key) : text;
    await deliver(this.#place(service), content, { name: backupName(device, now, service.encrypted), device }, stop);
  }

  #update(id: string, change: Partial<SavedService>): void {
    const { store } = this.#options;
    const config = store.get();
    store.set({ ...config, services: config.services.map((service) => (service.id === id ? { ...service, ...change } : service)) });
    this.#options.onChange();
  }

  #cancel(id: string): void {
    this.#running.get(id)?.abort();
    this.#running.delete(id);
    this.#retries.delete(id);
  }

  #succeeded(id: string, now: Date): void {
    this.#retries.delete(id);
    this.#update(id, { lastSuccess: now.toISOString(), problem: null, failedDays: [] });
  }

  #failed(id: string, { reason, message }: ServiceProblem, now: Date): void {
    this.#retries.set(id, nextRetry(this.#retries.get(id), now));
    const failedDays = [...new Set([...this.#find(id).failedDays, localDay(now)])].slice(-PATIENCE_DAYS);
    this.#update(id, { problem: { reason, text: message, at: now.toISOString() }, failedDays });
  }

  #viewOf({ id, kind, name, enabled, encrypted, values, lastSuccess, problem }: SavedService): ServiceView {
    const isSecret = (field: string) => !this.#kinds.find((other) => other.id === kind)?.fields.some((known) => known.id === field && known.kind !== "secret");
    const [secrets, shown] = [Object.keys(values).filter(isSecret), Object.entries(values).filter(([field]) => !isSecret(field))];
    const retry = problem && problem.reason !== "wrong" && problem.reason !== "full" ? this.#retries.get(id) : undefined;
    return {
      id, kind, name, enabled, encrypted, lastSuccess,
      values: Object.fromEntries(shown),
      savedSecrets: secrets.filter((field) => values[field] !== ""),
      busy: this.#running.has(id),
      problem: problem && { reason: problem.reason, text: problem.text },
      retryAt: retry ? new Date(retry.at).toISOString() : null,
    };
  }
}
