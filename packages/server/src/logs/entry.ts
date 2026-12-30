import { LOG_PAGES, LOG_PLACES, type LogPage, type ServiceReason } from "@sagnex/domain";
import { z } from "zod";

/** 出错的那一种记录。它要读回来给设置里看，所以写成可以核对的样子。 */
export const faultSchema = z.object({
  at: z.iso.datetime(),
  kind: z.literal("error"),
  place: z.enum(LOG_PLACES),
  page: z.enum(LOG_PAGES).nullable(),
  version: z.string(),
  /** 合着记的几次（日志-5） */
  times: z.int(),
  name: z.string(),
  text: z.string(),
  trace: z.array(z.string()),
});
export type Fault = z.infer<typeof faultSchema>;

/** 日志里能有的全部记录。每一项都不是用户写的内容（日志-4），加一种先改这里。 */
export type Entry =
  | { kind: "start"; version: string; /** 从哪一版换来的，没换时为 null */ before: string | null; node: string }
  | { kind: "stop" }
  | { kind: "backup"; /** 哪一种服务 */ service: string; result: "saved" | "skipped" | ServiceReason; ms: number }
  | { kind: "restored" }
  | { kind: "work"; type: "read" | "command" | "agent"; name: string | null; status: number; ms: number }
  | { kind: "stuck"; page: LogPage; ms: number }
  | Omit<Fault, "at">;

const MAX_TEXT = 300;
const MAX_LINE = 200;
const MAX_LINES = 10;
/** 后面引号里的是程序里的名称，不是用户的内容 */
const CODE_NAME = /\b(reading|setting|execute|on) '([A-Za-z_$][\w$]*)'/g;

const shortPath = (text: string) => text.replace(/(?:file:\/\/)?\/[^\s():]*?\/(?=(?:packages|node_modules)\/)/g, "").replace(/\/(?:home|Users)\/[^/\s]+/g, "~");

/** 去掉错误说明里引用的文字和网址，它们可能是用户的内容。 */
export function withoutQuotes(message: string): string {
  const [line = ""] = message.split("\n");
  const marked = line.replace(CODE_NAME, "$1 \u0001$2\u0001");
  const plain = marked.replace(/;? ?(?:visit )?https?:\/\/\S+/g, " …").replace(/"[^"]*"?|“[^”]*”?|`[^`]*`?|'[^']*'?/g, "“…”");
  return shortPath(plain.replaceAll("\u0001", "'")).slice(0, MAX_TEXT);
}

/** 只留“走到了哪一行”，不留第一行的说明，也不留电脑上的完整位置。 */
export function traceOf(stack: string): string[] {
  const lines = stack.split("\n").map((line) => line.trim()).filter((line) => /^at .|^[^\s]*@.+:\d+$/.test(line));
  return lines.slice(0, MAX_LINES).map((line) => shortPath(line.replace(/https?:\/\/[^/\s)]+/g, "").replace(/\?[^\s):]*/g, "")).slice(0, MAX_LINE));
}

/** 这两处的说明可能带着地址和账号，所以只留种类和位置。 */
const SILENT = ["backup", "login"];

/** 一个错误里可以记下来的部分。 */
export function describeFault(place: Fault["place"], error: unknown): Pick<Fault, "name" | "text" | "trace"> {
  if (!(error instanceof Error)) return { name: typeof error, text: "", trace: [] };
  const cause = error.cause instanceof Error ? ` ← ${withoutQuotes(error.cause.message)}` : "";
  return { name: error.name.slice(0, MAX_LINE), text: SILENT.includes(place) ? "" : withoutQuotes(error.message) + cause, trace: traceOf(error.stack ?? "") };
}

/** 是不是同一个错。 */
export const sameFault = ({ place, name, text, trace }: Omit<Fault, "at">) => JSON.stringify([place, name, text, trace[0] ?? ""]);
