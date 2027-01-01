import { createHash, randomUUID } from "node:crypto";
import { type AddService, type BackupServices, type EditService, LOCAL_BACKUPS, localDay, type LoginOffer, Refusal, REMIND_DAYS, type ServiceReason, type ServiceRules, type StartLogin } from "@sagnex/domain";
import { StoreProblem } from "putget";
import type { Logs } from "../logs/logs.ts";
import { backupsIn, putChecked, stockOf, tidy, tryOut } from "./deliver.ts";
import { lock, type LockKey, makeKey } from "./lock.ts";
import { LoginDesk } from "./logins.ts";
import { isDue, nextRetry, type Retry } from "./schedule.ts";
import { explained, problemOf, type Remote, ServiceBook, type ServiceProblem } from "./service-book.ts";
import { checkedPassword, filledIn } from "./service-form.ts";
import type { SavedService, ServiceStore } from "./service-store.ts";
import { BackupShelf } from "./shelf.ts";
import { outdated } from "./tidy.ts";

const MINUTE = 60_000;
/** 没成功的日子最多记这么多，够判断要不要提醒 */
const LONGEST_REMIND = Math.max(...REMIND_DAYS.map((days) => days ?? 0));

export interface KeeperOptions {
  store: ServiceStore;
  dataFolder: string;
  /** 现在的全部内容，写成备份文件 */
  makeBackup: () => string;
  onChange: () => void;
  remote?: Remote;
  /** 每次备份的结果，和意外的错误，记在这里 */
  logs?: Pick<Logs, "add" | "fault">;
}

/** 内容的校验码，不算导出的时刻。加密的方式变了也算变了（备份-35）。 */
function digestOf(text: string, key: LockKey | null): string {
  const content = { ...(JSON.parse(text) as object), exportedAt: null, checksum: null };
  return createHash("sha256").update(key?.salt ?? "").update(JSON.stringify(content)).digest("hex");
}

/** 管着“这台电脑”和全部备份服务：什么时候送、送没送成。已经存好的备份归 shelf 管。 */
export class BackupKeeper {
  readonly shelf: BackupShelf;
  readonly logins: LoginDesk;
  readonly #makeBackup: () => string;
  readonly #onChange: () => void;
  readonly #book: ServiceBook;
  readonly #logs: KeeperOptions["logs"];
  readonly #stop = new AbortController();
  /** 正在备份的，每个服务同一时间只有一次（备份-13） */
  readonly #running = new Map<string, AbortController>();
  readonly #retries = new Map<string, Retry>();

  constructor({ store, dataFolder, makeBackup, onChange, remote, logs }: KeeperOptions) {
    this.#logs = logs;
    this.#makeBackup = makeBackup;
    this.#onChange = onChange;
    this.#book = new ServiceBook({ store, dataFolder, onChange, ...(remote && { remote }) });
    this.logins = new LoginDesk(this.#book.login, this.#stop.signal);
    this.shelf = new BackupShelf(this.#book, { isBusy: (id) => this.#running.has(id), stop: this.#stop.signal });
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
    for (const service of this.#book.services) if (!this.#running.has(service.id) && isDue(service, this.#retries.get(service.id), now)) void this.run(service.id, now, true);
  }

  view(): BackupServices {
    return this.#book.view((id) => ({ busy: this.#running.has(id), retry: this.#retries.get(id) }));
  }

  /** 先试一遍，通过了才保存并启用，然后马上送一次。没通过时什么都不改。 */
  async add({ kind, name, values: typed, encrypted, rules, password }: AddService): Promise<void> {
    const values = filledIn(this.#book.kindOf(kind).fields, typed, undefined, this.logins.tokenOf);
    const checked = this.#passwordFor(encrypted, password);
    await this.#test({ kind, values });
    await this.#useKey(checked);
    const id = randomUUID();
    const empty = { lastSuccess: null, problem: null, failedDays: [], last: null, skipped: false, pinned: [], stock: null };
    this.#book.change({ services: [...this.#book.config.services, { ...empty, id, kind, name, values, encrypted, rules, enabled: true }] });
    void this.run(id);
  }

  /** 备份-46：先给网址和代码，等用户同意。修改时，密码空着就用保存的。 */
  startLogin({ kind, values: typed, service }: StartLogin): Promise<LoginOffer> {
    const before = service === null ? undefined : this.#added(service);
    const others = this.#book.kindOf(kind).fields.filter((field) => field.kind !== "login");
    const values = filledIn(others, typed, before, this.logins.tokenOf);
    return explained(() => this.logins.start(kind, values));
  }

  /** 改名称和连接。连接变了要先试一遍，再马上送一次；只改名称不用。 */
  async edit(id: string, { name, values: typed }: EditService): Promise<void> {
    const before = this.#added(id);
    const { fields } = this.#book.kindOf(before.kind);
    const values = filledIn(fields, typed, before, this.logins.tokenOf);
    const same = fields.every((field) => values[field.id] === before.values[field.id]);
    if (same && !before.problem) return this.#book.update(id, { name });
    await this.#test({ kind: before.kind, values });
    this.#cancel(id);
    this.#book.update(id, { name, values, problem: null, failedDays: [], ...(!same && { last: null, stock: null }) });
    if (this.#book.find(id).enabled) void this.run(id);
  }

  /** 备份-34：改备份规则，立即生效。清理要等下次备份成功（备份-37）。 */
  async setRules(id: string, { encrypted, rules, password }: ServiceRules): Promise<void> {
    this.#book.find(id);
    if (id === LOCAL_BACKUPS && (encrypted || rules.every === "manual")) throw new Refusal("这台电脑上的备份不加密，也不能只手动。");
    await this.#useKey(this.#passwordFor(encrypted, password));
    this.#book.update(id, { encrypted, rules });
  }

  async test(id: string): Promise<void> {
    await this.#test(this.#book.find(id));
  }

  turn(id: string, on: boolean): void {
    this.#cancel(this.#added(id).id);
    this.#book.update(id, { enabled: on, problem: null, failedDays: [] });
    if (on) void this.run(id);
  }

  /** 备份-29：只删本机保存的设置和密码，不动那边已有的备份。 */
  remove(id: string): void {
    this.#cancel(this.#added(id).id);
    this.#book.change({ services: this.#book.config.services.filter((service) => service.id !== id) });
  }

  /** 备份-23：只对以后的备份有效。 */
  async setPassword(password: string): Promise<void> {
    await this.#useKey(checkedPassword(password));
  }

  /** 送一次。结果记在这个服务上，不抛出错误。正在送时不重复。auto：不是用户点的，内容没变可以跳过。 */
  async run(id: string, now = new Date(), auto = false): Promise<void> {
    if (this.#running.has(id)) return;
    const cancel = new AbortController();
    this.#running.set(id, cancel);
    this.#onChange();
    const start = performance.now();
    const note = (result: ServiceReason | "saved" | "skipped") => this.#logs?.add({ kind: "backup", service: this.#book.find(id).kind, result, ms: Math.round(performance.now() - start) });
    try {
      const result = await this.#deliver(this.#book.find(id), now, auto, AbortSignal.any([cancel.signal, this.#stop.signal]));
      if (cancel.signal.aborted) return;
      this.#retries.delete(id);
      this.#book.update(id, { ...result, lastSuccess: now.toISOString(), problem: null, failedDays: [] });
      note(result.skipped ? "skipped" : "saved");
    } catch (error) {
      if (cancel.signal.aborted || this.#stop.signal.aborted) return;
      note(this.#failed(id, problemOf(error), now));
    } finally {
      if (this.#running.get(id) === cancel) this.#running.delete(id);
      if (!this.#stop.signal.aborted) this.#onChange();
    }
  }

  /** 存一份，或者看过以后跳过，再按规则清理。清理没成功不影响这一份，下次再清理。 */
  async #deliver(service: SavedService, now: Date, auto: boolean, stop: AbortSignal): Promise<Pick<SavedService, "last" | "skipped" | "stock">> {
    const { id, encrypted, last } = service;
    const { key: saved } = this.#book.config;
    if (encrypted && !saved) throw new StoreProblem("wrong", "还没有设备份密码");
    const key = encrypted ? saved : null;
    const place = this.#book.open(service);
    const text = this.#makeBackup();
    const digest = digestOf(text, key);
    const maySkip = auto && service.rules.skipSame && last?.digest === digest;
    const skipped = maySkip && (await backupsIn(place, this.#book.viewer(id), stop)).some(({ name }) => name === last.name);
    const name = skipped ? last.name : this.#book.viewer(id).naming.nameFor(now, encrypted);
    if (!skipped) await putChecked(place, name, Buffer.from(key ? lock(text, key) : text), stop);
    // 规则和“一直保留”可能刚改过，所以清理时再读一遍。
    const left = await tidy(place, this.#book.viewer(id), (backups) => outdated(backups, this.#book.find(id).rules, now), stop).catch(() => null);
    return { last: { name, digest }, skipped, stock: left ? stockOf(left) : service.stock };
  }

  /** 用户自己添加的服务。“这台电脑”不能修改连接、停用、移除（备份-42）。 */
  #added(id: string): SavedService {
    if (id === LOCAL_BACKUPS) throw new Refusal("这台电脑上的自动备份不能停用或移除。");
    return this.#book.find(id);
  }

  #test(service: Pick<SavedService, "kind" | "values">): Promise<void> {
    return explained(() => tryOut(this.#book.open(service), this.#stop.signal));
  }

  /** 要加密而还没有备份密码时，必须现在设一个。不需要设时返回 null。 */
  #passwordFor(encrypted: boolean, password: string | null): string | null {
    return encrypted && !this.#book.config.key ? checkedPassword(password) : null;
  }

  async #useKey(password: string | null): Promise<void> {
    if (password !== null) this.#book.change({ key: await makeKey(password) });
  }

  #cancel(id: string): void {
    this.#running.get(id)?.abort();
    this.#running.delete(id);
    this.#retries.delete(id);
  }

  #failed(id: string, { reason, message, cause }: ServiceProblem, now: Date): ServiceReason {
    if (cause) this.#logs?.fault("backup", cause);
    this.#retries.set(id, nextRetry(this.#retries.get(id), now));
    const failedDays = [...new Set([...this.#book.find(id).failedDays, localDay(now)])].slice(-LONGEST_REMIND);
    this.#book.update(id, { problem: { reason, text: message, at: now.toISOString() }, failedDays });
    return reason;
  }
}
