import type { AnyCommand } from "@sagnex/domain";
import { useEffect, useEffectEvent, useState } from "react";
import { createStore, useStore } from "@/base/store";
import { perform } from "./perform";

interface Edit {
  text: string;
  /** 开始改的时候，保存着的是什么。别处同时改过时，靠它发现 */
  from: string | null;
  /** 上次没保存成功。再改时以最新的内容为准 */
  failed: boolean;
}

/** 一个输入框正在改的文字，只在输入框还在时有。 */
const createEditor = () => ({ edit: createStore<Edit | null>(null), saving: false, again: false });
type Editor = ReturnType<typeof createEditor>;

export interface TextEditOptions {
  saved: string | null;
  commandOf: (from: string | null, to: string | null) => AnyCommand;
  /** 保存成功后怎么说 */
  done: string;
  /** 不能留空时，空着离开会恢复原来的文字，并调用它说明 */
  onBlank?: () => void;
}

/** 从什么改成什么。没有变化，或者不能留空却空着时，为 null。 */
function changeOf({ text, failed, ...edit }: Edit, { saved, onBlank }: TextEditOptions) {
  const to = text.trim() || null;
  const from = failed ? saved : edit.from;
  if (to === null && onBlank) {
    onBlank();
    return null;
  }
  return to === from ? null : { from, to };
}

async function commit(editor: Editor, options: TextEditOptions): Promise<void> {
  const { edit } = editor;
  const now = edit.get();
  if (!now) return;
  if (editor.saving) {
    editor.again = true;
    return;
  }
  const change = changeOf(now, options);
  if (!change) return edit.set(null);
  editor.saving = true;
  const ok = await perform(options.commandOf(change.from, change.to), options.done, () => {
    const later = edit.get();
    // 等待保存时又写了别的，就留着，接着从刚保存的内容改起。
    if (later) edit.set(later.text === now.text ? null : { ...later, from: change.to, failed: false });
  });
  const left = edit.get();
  if (!ok && left) edit.set({ ...left, failed: true });
  editor.saving = false;
  const more = editor.again && ok;
  editor.again = false;
  if (more) await commit(editor, { ...options, saved: change.to });
}

/** 抽屉-2：直接改文字，离开输入框就保存。没有保存按钮。 */
export function useTextEdit(options: TextEditOptions) {
  const { saved } = options;
  const [editor] = useState(createEditor);
  const edit = useStore(editor.edit);
  const save = () => void commit(editor, options);
  // 关掉抽屉或换页面时，输入框来不及“离开”，在这里补上。
  const saveOnClose = useEffectEvent(save);
  useEffect(() => () => saveOnClose(), []);
  return {
    value: edit?.text ?? saved ?? "",
    onChange: (text: string) => editor.edit.set({ text, from: edit && !edit.failed ? edit.from : saved, failed: false }),
    onBlur: save,
  };
}
