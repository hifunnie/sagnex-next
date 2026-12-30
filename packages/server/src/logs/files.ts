import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import path from "node:path";
import { localDay } from "@sagnex/domain";

const FILE_BYTES = 1_000_000;
const TOTAL_BYTES = 20_000_000;
const NAME = /^(\d{4}-\d{2}-\d{2})-(\d{3,})\.jsonl$/;

interface LogFile {
  name: string;
  day: string;
  part: number;
  bytes: number;
}

/** 日志文件：每天一组，太大就换一个，按天数和总大小清理（日志-6 到 日志-8）。 */
export class LogFiles {
  readonly #folder: string;
  /** 正在写的那个 */
  #current: LogFile | null = null;

  constructor(dataFolder: string) {
    this.#folder = path.join(dataFolder, "logs");
  }

  /** 从旧到新。 */
  list(): LogFile[] {
    if (!existsSync(this.#folder)) return [];
    const files = readdirSync(this.#folder).flatMap((name) => {
      const [, day, part] = NAME.exec(name) ?? [];
      return day && part ? { name, day, part: Number(part), bytes: statSync(path.join(this.#folder, name)).size } : [];
    });
    return files.toSorted((a, b) => a.day.localeCompare(b.day) || a.part - b.part);
  }

  append(text: string, keepDays: number, now: Date): void {
    if (!existsSync(this.#folder)) this.#makeFolder();
    const file = this.#fileFor(localDay(now));
    const isNew = file !== this.#current;
    // 上次写到一半断电的那一行，不能和新的连在一起。
    const whole = isNew && file.bytes > 0 && !this.#readFile(file.name).endsWith("\n") ? `\n${text}` : text;
    appendFileSync(path.join(this.#folder, file.name), whole, { mode: 0o600 });
    file.bytes += Buffer.byteLength(whole);
    this.#current = file;
    if (isNew) this.tidy(keepDays, now);
  }

  /** 今天写在哪个文件里：接着写最后一个，满了就换下一个。 */
  #fileFor(day: string): LogFile {
    const last = this.#current?.day === day ? this.#current : this.list().findLast((file) => file.day === day);
    if (last && last.bytes < FILE_BYTES) return last;
    const part = (last?.part ?? 0) + 1;
    return { name: `${day}-${String(part).padStart(3, "0")}.jsonl`, day, part, bytes: 0 };
  }

  tidy(keepDays: number, now: Date): void {
    const first = localDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - keepDays + 1));
    let total = 0;
    // 留出一个文件的大小，这样写满现在这个也不会超过。
    for (const { name, day, bytes } of this.list().toReversed()) {
      total += bytes;
      if (day < first || total > TOTAL_BYTES - FILE_BYTES) this.#remove(name);
    }
  }

  read(): string {
    return this.list().map(({ name }) => this.#readFile(name)).join("\n").replaceAll("\n\n", "\n");
  }

  clear(): void {
    for (const { name } of this.list()) this.#remove(name);
    this.#current = null;
  }

  #readFile(name: string): string {
    return readFileSync(path.join(this.#folder, name), "utf8");
  }

  #remove(name: string): void {
    rmSync(path.join(this.#folder, name), { force: true });
  }

  /** 只建最后一层。数据文件夹不在了就不建：那是出了别的问题，不能悄悄建一个新的。 */
  #makeFolder(): void {
    mkdirSync(this.#folder, { mode: 0o700 });
  }
}
