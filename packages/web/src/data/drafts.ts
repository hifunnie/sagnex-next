import type { Scope } from "@sagnex/domain";
import { createStore, useStore } from "@/base/store";
import { perform } from "./perform";

/** 写到一半的备注。关掉浮层、换页面、保存失败都不会丢（补-7）。 */
const store = createStore<ReadonlyMap<string, string>>(new Map());

const keyOf = (type: Scope, id: string) => `${type} ${id}`;

function setDraft(key: string, text: string): void {
  const next = new Map(store.get());
  if (text) next.set(key, text);
  else next.delete(key);
  store.set(next);
}

/** 正在提交的，以及没提交成功的。同样的内容再提交时用同一个编号，不会写成两条。 */
const attempts = new Map<string, { id: string; content: string; busy: boolean }>();

/** 一项内容的备注草稿，以及保存它的方法。 */
export function useNoteDraft(targetType: Scope, targetId: string) {
  const key = keyOf(targetType, targetId);
  const draft = useStore(store).get(key) ?? "";
  const save = () => {
    const content = draft.trim();
    const last = attempts.get(key);
    if (!content || last?.busy) return;
    const attempt = { id: last?.content === content ? last.id : crypto.randomUUID(), content, busy: true };
    attempts.set(key, attempt);
    const command = { name: "add-note", input: { id: attempt.id, targetType, targetId, content } } as const;
    const onDone = () => {
      attempts.delete(key);
      // 等待保存时又写了别的，就留着。
      if (store.get().get(key)?.trim() === content) setDraft(key, "");
    };
    void perform(command, "备注已保存", onDone).finally(() => (attempt.busy = false));
  };
  return { draft, setDraft: (text: string) => setDraft(key, text), save };
}
