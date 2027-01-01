/** 和哪几版比（部署-31）：tags 从新到旧，写法相同的只留最新的一个。 */
export function versionsToTry(tags: readonly string[], formatOf: (tag: string) => string): string[] {
  const seen = new Set<string>();
  return tags.filter((tag) => {
    const format = formatOf(tag);
    return !seen.has(format) && seen.add(format);
  });
}
