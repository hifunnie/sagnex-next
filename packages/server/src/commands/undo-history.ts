import { randomUUID } from "node:crypto";
import type { Settings } from "@sagnex/domain";
import type { Change } from "../storage/workspace-store.ts";

const MAX_KEPT = 100;

/** 一步操作带来的全部变化。 */
export type Step = { kind: "workspace"; changes: Change[] } | { kind: "settings"; before: Settings; after: Settings };

/** 记住最近的变化，供撤销使用。只放在内存里，重新启动后不能再撤销之前的操作。 */
export class UndoHistory {
  readonly #kept = new Map<string, Step>();

  add(step: Step): string {
    const id = randomUUID();
    this.#kept.set(id, step);
    const [oldest] = this.#kept.keys();
    if (this.#kept.size > MAX_KEPT && oldest) this.#kept.delete(oldest);
    return id;
  }

  get(id: string): Step | undefined {
    return this.#kept.get(id);
  }

  /** 最近的一步。没有时为 null */
  latest(): string | null {
    return [...this.#kept.keys()].at(-1) ?? null;
  }

  clear(): void {
    this.#kept.clear();
  }

  remove(id: string): void {
    this.#kept.delete(id);
  }
}
