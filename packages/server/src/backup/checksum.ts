import { createHash } from "node:crypto";

/** 固定写法的 JSON（RFC 8785）：字段按名称排序，没有空格，这样同样的内容校验码才相同。 */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  const fields = Object.entries(value).toSorted(([a], [b]) => (a < b ? -1 : 1));
  return `{${fields.map(([key, item]) => `${JSON.stringify(key)}:${canonical(item)}`).join(",")}}`;
}

/** 除了 checksum 自己，其他内容的校验码。 */
export function checksumOf(snapshot: object): string {
  const content = Object.fromEntries(Object.entries(snapshot).filter(([key]) => key !== "checksum"));
  return createHash("sha256").update(canonical(content)).digest("hex");
}
