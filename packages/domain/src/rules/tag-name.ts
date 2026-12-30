/** 判断重名用：忽略大小写、首尾空格和多余空格。 */
export function tagKey(name: string): string {
  return name.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();
}
