import { randomUUID } from "node:crypto";
import type { Settings } from "@sagnex/domain";
import type { Change } from "../storage/workspace-store.ts";

const MAX_KEPT = 100;

/** 在界面里做的。agent 做的用它那次连接的编号（接口-20）。 */
export const USER = "user";

/** 一步操作带来的全部变化。 */
export type Step = { kind: "workspace"; changes: Change[] } | { kind: "settings"; before: Settings; after: Settings };

/** 记住最近的变化，供撤销使用。只放在内存里，重新启动后不能再撤销之前的操作。 */
export class UndoHistory {
  readonly #kept = new Map<string, { by: string; step: Step }>();

  add(by: string, step: Step): string {
    const id = randomUUID();
    this.#kept.set(id, { by, step });
    const [oldest] = this.#kept.keys();
    if (this.#kept.size > MAX_KEPT && oldest) this.#kept.delete(oldest);
    return id;
  }

  get(id: string): Step | undefined {
    return this.#kept.get(id)?.step;
  }

  /** 他最近做的一步。没有时为 null */
  latest(by: string): string | null {
    return [...this.#kept].findLast(([, kept]) => kept.by === by)?.[0] ?? null;
  }

  clear(): void {
    this.#kept.clear();
  }

  remove(id: string): void {
    this.#kept.delete(id);
  }
}
