type Groups = Map<unknown, unknown[]>;

/** 已经分好的组。数据有变化时总是换成新的数组，不在原来的上面改，所以可以一直记着；数组不用了，这里也跟着清掉。 */
const known = new WeakMap<readonly object[], Map<PropertyKey, Groups>>();

/**
 * 找出某一项等于 value 的全部行，次序不变。
 * 同一份数据只分一次组，几百张卡片各找各的也不会变慢。
 */
export function rowsWhere<T extends object, K extends keyof T>(rows: readonly T[], key: K, value: T[K]): readonly T[] {
  const byKey = known.get(rows) ?? new Map<PropertyKey, Groups>();
  known.set(rows, byKey);
  const groups = byKey.get(key) ?? (Map.groupBy(rows, (row) => row[key]));
  byKey.set(key, groups);
  return (groups.get(value) ?? []) as T[];
}
