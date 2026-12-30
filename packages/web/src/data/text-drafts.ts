import type { AnyCommand } from "@sagnex/domain";
import { useEffect, useEffectEvent } from "react";
import { createStore, useStore } from "@/base/store";
import { perform } from "./perform";

interface Draft {
  text: string;
  /** 开始改的时候，保存着的是什么。别处同时改过时，靠它发现 */
  from: string | null;
  /** 上次没保存成功。再改时以最新的内容为准 */
  failed: boolean;
}

/** 正在改、还没保存的文字。换一项内容、关掉抽屉、保存失败都不会丢（抽屉-3）。 */
const store = createStore<ReadonlyMap<string, Draft>>(new Map());
const saving = new Set<string>();
const waiting = new Set<string>();

function setDraft(key: string, draft: Draft | null): void {
  const next = new Map(store.get());
  if (draft) next.set(key, draft);
  else next.delete(key);
  store.set(next);
}

export interface TextDraftOptions {
  /** 每一处不同，例如“task t1 title” */
  id: string;
  saved: string | null;
  commandOf: (from: string | null, to: string | null) => AnyCommand;
  /** 保存成功后怎么说 */
  done: string;
  /** 不能留空时，空着离开会恢复原来的文字，并调用它说明 */
  onBlank?: () => void;
}

/** 从什么改成什么。没有变化，或者不能留空却空着时，为 null。 */
function changeOf(draft: Draft, { saved, onBlank }: TextDraftOptions) {
  const to = draft.text.trim() || null;
  const from = draft.failed ? saved : draft.from;
  if (to === null && onBlank) {
    onBlank();
    return null;
  }
  return to === from ? null : { from, to };
}

async function send(options: TextDraftOptions, text: string, { from, to }: { from: string | null; to: string | null }): Promise<boolean> {
  const { id, commandOf, done } = options;
  const ok = await perform(commandOf(from, to), done, () => {
    const now = store.get().get(id);
    // 等待保存时又写了别的，就留着，接着从刚保存的内容改起。
    if (now) setDraft(id, now.text === text ? null : { ...now, from: to, failed: false });
  });
  const now = store.get().get(id);
  if (!ok && now) setDraft(id, { ...now, failed: true });
  return ok;
}

async function commit(options: TextDraftOptions): Promise<void> {
  const { id } = options;
  const draft = store.get().get(id);
  if (!draft) return;
  if (saving.has(id)) return void waiting.add(id);
  const change = changeOf(draft, options);
  if (!change) return setDraft(id, null);
  saving.add(id);
  const ok = await send(options, draft.text, change);
  saving.delete(id);
  if (waiting.delete(id) && ok) await commit({ ...options, saved: change.to });
}

/** 抽屉-2：直接改文字，离开输入框就保存。没有保存按钮。 */
export function useTextDraft(options: TextDraftOptions) {
  const { id, saved } = options;
  const draft = useStore(store).get(id);
  const save = () => void commit(options);
  // 关掉抽屉或换页面时，输入框来不及“离开”，在这里补上。
  const saveOnClose = useEffectEvent(save);
  useEffect(() => () => saveOnClose(), []);
  return {
    value: draft?.text ?? saved ?? "",
    onChange: (text: string) => setDraft(id, { text, from: draft && !draft.failed ? draft.from : saved, failed: false }),
    onBlur: save,
  };
}
