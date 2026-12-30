import type { Workspace } from "./workspace.ts";

/** 每种内容各有多少。 */
export type Counts = Record<keyof Workspace, number>;

/** 恢复之前给使用者看的说明。 */
export interface RestorePreview {
  exportedAt: string;
  now: Counts;
  file: Counts;
  /** 现在数据的标识。确认恢复时带回来，中间又改过就要重新检查 */
  stamp: string;
}

export const countsOf = (workspace: Workspace) =>
  Object.fromEntries(Object.entries(workspace).map(([name, rows]) => [name, rows.length])) as Counts;
