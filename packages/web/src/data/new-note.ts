import type { Scope } from "@sagnex/domain";
import { useRef, useState } from "react";
import { perform } from "./perform";

/** 写一条新备注。不留草稿：取消或离开后，没保存的就没有了（抽屉-3）。 */
export function useNewNote(targetType: Scope, targetId: string) {
  const [text, setText] = useState<string | null>(null);
  /** 上次提交的。没保存成功时，同样的内容再提交用同一个编号，不会写成两条 */
  const last = useRef<{ id: string; content: string; busy: boolean } | null>(null);
  const save = () => {
    const content = text?.trim() ?? "";
    const before = last.current;
    if (!content || before?.busy) return;
    const attempt = { id: before?.content === content ? before.id : crypto.randomUUID(), content, busy: true };
    last.current = attempt;
    const command = { name: "add-note", input: { id: attempt.id, targetType, targetId, content } } as const;
    const onDone = () => {
      last.current = null;
      // 等待保存时又写了别的，就留着。
      setText((now) => (now?.trim() === content ? null : now));
    };
    void perform(command, "备注已保存", onDone).finally(() => (attempt.busy = false));
  };
  return { text, start: () => setText((now) => now ?? ""), change: setText, cancel: () => setText(null), save };
}
