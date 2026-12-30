import { type BackupRules, LOCAL_BACKUPS, type OpenedBackup, Refusal, type StoredBackup } from "@sagnex/domain";
import type { SavedFile } from "../storage/database.ts";
import { backupsIn, step, stockOf } from "./deliver.ts";
import { isLocked, unlock } from "./lock.ts";
import { explained, type ServiceBook } from "./service-book.ts";
import type { Place } from "./services/service.ts";
import { outdated } from "./tidy.ts";

export interface ShelfOptions {
  localBackups: () => SavedFile[];
  isBusy: (id: string) => boolean;
  stop: AbortSignal;
}

/** 已经存好的备份：列出来、取回、打开、删除、标记。 */
export class BackupShelf {
  readonly #book: ServiceBook;
  readonly #options: ShelfOptions;

  constructor(book: ServiceBook, options: ShelfOptions) {
    this.#book = book;
    this.#options = options;
  }

  /** 备份-30、备份-38：一个来源里的全部备份，新的在前。 */
  async list(id: string): Promise<StoredBackup[]> {
    if (id !== LOCAL_BACKUPS) return explained(() => this.#listed(id, this.#open(id)));
    const files = this.#options.localBackups().toReversed();
    return files.map(({ file, savedAt, bytes }) => ({ name: file, savedAt: savedAt.toISOString(), own: true, encrypted: false, bytes, pinned: false }));
  }

  /** 备份-41：一份备份原来的内容，加密的还是加密的。只能取列出来的，这样名称里带路径也没用。 */
  async read(id: string, name: string): Promise<Buffer> {
    if (id === LOCAL_BACKUPS) {
      const file = this.#options.localBackups().find((saved) => saved.file === name);
      if (!file) throw gone();
      return Buffer.from(file.read());
    }
    return explained(async () => {
      const place = this.#open(id);
      if (!(await this.#listed(id, place)).some((backup) => backup.name === name)) throw gone();
      return step(this.#options.stop, (signal) => place.get(name, signal));
    });
  }

  fetch = async (id: string, name: string, password: string | null): Promise<OpenedBackup> => this.open((await this.read(id, name)).toString("utf8"), password);

  /** 备份-31：先试本机存的钥匙，打不开再要密码。问到的密码只用这一次。 */
  async open(text: string, password: string | null): Promise<OpenedBackup> {
    if (!isLocked(text)) return { text };
    const { key } = this.#book.config;
    const plain = (key && (await unlock(text, key))) ?? (password === null ? null : await unlock(text, password));
    if (plain !== null) return { text: plain };
    if (password === null) return { locked: true };
    throw new Refusal("打不开：密码不对，或者文件被改过。现在的内容没有变。");
  }

  /** 备份-39：删掉几份。只删列出来的，已经不在的不算错。 */
  async remove(id: string, names: readonly string[]): Promise<void> {
    if (this.#options.isBusy(id)) throw new Refusal("正在备份，等它做完再删。");
    await explained(async () => {
      const place = this.#open(id);
      const chosen = (await this.#listed(id, place)).filter(({ name }) => names.includes(name));
      for (const { name } of chosen) await step(this.#options.stop, (signal) => place.remove(name, signal));
      await this.#listed(id, place);
    });
    this.#book.update(id, { pinned: this.#book.find(id).pinned.filter((name) => !names.includes(name)) });
  }

  /** 备份-40：标成“一直保留”，或取消。 */
  pin(id: string, name: string, on: boolean): void {
    const others = this.#book.find(id).pinned.filter((other) => other !== name);
    this.#book.update(id, { pinned: on ? [...others, name] : others });
  }

  /** 备份-37：换成这样的规则，下次清理会比现在多删几份。 */
  async wouldRemove(id: string, rules: BackupRules): Promise<number> {
    const backups = await this.list(id);
    const now = new Date();
    const already = new Set(outdated(backups, this.#book.find(id).rules, now));
    return outdated(backups, rules, now).filter((name) => !already.has(name)).length;
  }

  #open(id: string): Place {
    return this.#book.open(this.#book.find(id));
  }

  /** 看一遍那边有什么，顺便记下一共几份、多大。 */
  async #listed(id: string, place: Place): Promise<StoredBackup[]> {
    const { pinned, stock } = this.#book.find(id);
    const backups = await backupsIn(place, { device: this.#book.config.device, pinned }, this.#options.stop);
    const now = stockOf(backups);
    if (now.count !== stock?.count || now.bytes !== stock.bytes) this.#book.update(id, { stock: now });
    return backups;
  }
}

const gone = () => new Refusal("这份备份已经不在了，请重新选择。");
