import type { LogChange, LogPage, LogPlace, LogView } from "@sagnex/domain";
import { describeFault, type Entry, type Fault, sameFault } from "./entry.ts";
import { LogFiles } from "./files.ts";
import { problemsIn } from "./problems.ts";
import { openLogSettings } from "./settings.ts";

const WRITE_MS = 250;
const MINUTE = 60_000;
const DETAIL_MS = 24 * 60 * MINUTE;
/** 同时记着多少种错，防止一直变多 */
const MOST_KINDS = 200;

interface Recent {
  /** 上次写进去的时刻 */
  written: number;
  /** 之后又出现、还没写的 */
  waiting: Fault | null;
}

/** 软件自己的运行记录，规则见 docs/09。任何一步没成功，都不影响别的（日志-10）。 */
export class Logs {
  readonly #files: LogFiles;
  readonly #settings: ReturnType<typeof openLogSettings>;
  readonly #version: string;
  readonly #now: () => Date;
  readonly #recent = new Map<string, Recent>();
  #lines: string[] = [];
  #timer: NodeJS.Timeout | null = null;

  constructor({ dataFolder, version, now = () => new Date() }: { dataFolder: string; version: string; now?: () => Date }) {
    this.#files = new LogFiles(dataFolder);
    this.#settings = openLogSettings(dataFolder);
    this.#version = version;
    this.#now = now;
  }

  /** 现在是不是“详细”（日志-9）。 */
  get detailed(): boolean {
    const { detailUntil } = this.#settings.get();
    return detailUntil !== null && this.#now().getTime() < Date.parse(detailUntil);
  }

  /** 先攒着，过一会儿一起写。 */
  add(entry: Entry): void {
    this.#put({ at: this.#now().toISOString(), ...entry });
  }

  /** 记下启动，和从哪一版换来的。 */
  started(): void {
    const { version: before } = this.#settings.get();
    this.add({ kind: "start", version: this.#version, before: before === this.#version ? null : before, node: process.version });
    this.#quietly(() => this.#settings.set({ version: this.#version }));
    this.#write();
  }

  stopped(): void {
    this.add({ kind: "stop" });
    this.#settle();
  }

  /** 出错了：终端里显示，也马上写进日志。同一个错一分钟最多写一条（日志-5）。 */
  fault(place: LogPlace, error: unknown, page: LogPage | null = null): void {
    const at = this.#now();
    const fault: Fault = { at: at.toISOString(), kind: "error", place, page, version: this.#version, times: 1, ...describeFault(place, error) };
    const key = sameFault(fault);
    const recent = this.#recent.get(key);
    const waiting = recent?.waiting?.times ?? 0;
    if (recent && at.getTime() - recent.written < MINUTE) {
      recent.waiting = { ...fault, times: waiting + 1 };
      return;
    }
    if (this.#recent.size >= MOST_KINDS) this.#settle();
    this.#recent.set(key, { written: at.getTime(), waiting: null });
    console.error([`${fault.at} 出错（${place}）：${fault.name} ${fault.text}`, ...fault.trace].join("\n    "));
    this.#put({ ...fault, times: waiting + 1 });
    this.#write();
  }

  view(): LogView {
    this.#settle();
    const { keepDays, detailUntil } = this.#settings.get();
    const rest = this.#quietly(() => ({ bytes: this.#files.list().reduce((sum, { bytes }) => sum + bytes, 0), problems: problemsIn(this.#files.read()) }));
    return { keepDays, detailUntil: this.detailed ? detailUntil : null, ...(rest ?? { bytes: 0, problems: [] }) };
  }

  change({ keepDays, detail }: LogChange): void {
    this.#settings.set({
      ...(keepDays !== undefined && { keepDays }),
      ...(detail !== undefined && { detailUntil: detail ? new Date(this.#now().getTime() + DETAIL_MS).toISOString() : null }),
    });
    this.#quietly(() => this.#files.tidy(this.#settings.get().keepDays, this.#now()));
  }

  /** 留着的全部日志，一行一条。 */
  read(): string {
    this.#settle();
    return this.#quietly(() => this.#files.read()) ?? "";
  }

  clear(): void {
    this.#lines = [];
    this.#recent.clear();
    this.#files.clear();
  }

  #put(row: { at: string } & Entry): void {
    this.#lines.push(JSON.stringify(row));
    this.#timer ??= setTimeout(() => this.#write(), WRITE_MS).unref();
  }

  /** 把还没写的次数和记录都写进去。 */
  #settle(): void {
    for (const { waiting } of this.#recent.values()) if (waiting) this.#put(waiting);
    this.#recent.clear();
    this.#write();
  }

  #write(): void {
    if (this.#timer) clearTimeout(this.#timer);
    this.#timer = null;
    if (this.#lines.length === 0) return;
    const text = `${this.#lines.join("\n")}\n`;
    this.#lines = [];
    this.#quietly(() => this.#files.append(text, this.#settings.get().keepDays, this.#now()));
  }

  #quietly<T>(work: () => T): T | null {
    try {
      return work();
    } catch {
      return null;
    }
  }
}
