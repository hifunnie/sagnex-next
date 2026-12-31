/** 判断重名用：忽略大小写、首尾空格和多余空格。 */
export function tagKey(name: string): string {
  return name.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();
}

/** 找同名的标签。 */
export const tagNamed = <T extends { name: string }>(tags: readonly T[], name: string): T | undefined => tags.find((tag) => tagKey(tag.name) === tagKey(name));
