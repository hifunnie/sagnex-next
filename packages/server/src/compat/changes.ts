type Rows = Record<string, unknown>[];
/** 旧版读到的内容。旧版的写法和现在的不一定一样，所以不用现在的类型。 */
export type OldWorkspace = Record<string, Rows>;

interface Change {
  /** 升级到第几版数据库时变的 */
  structure: number;
  apply: (old: OldWorkspace) => OldWorkspace;
}

/** 有意改变的内容（部署-30）。没写在这里的，新版读到的必须和旧版的一模一样。 */
export const CHANGES: readonly Change[] = [
  // 先后多了说明，以前的都没有写。
  { structure: 2, apply: (old) => ({ ...old, hardLinks: (old["hardLinks"] ?? []).map((link) => ({ ...link, description: null })) }) },
];

export const expectedFrom = (old: OldWorkspace, structure: number): OldWorkspace =>
  CHANGES.filter((change) => change.structure > structure).reduce((now, { apply }) => apply(now), old);
