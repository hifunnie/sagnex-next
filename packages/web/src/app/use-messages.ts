import { useEffect } from "react";
import { setReporter, undoStep } from "@/data/perform";
import { refresh, useWorkspaceState } from "@/data/workspace";
import { hideToast, showProblem, showToast } from "@/ui";

setReporter(({ text, problem, undo, retry }) => void (problem ? showProblem(text, retry) : showToast(text, undo)));

/** 连不上时说明并可以重试，连上后自动收起（补-7）。 */
export function useConnectionMessage(): void {
  const { connected } = useWorkspaceState();
  useEffect(() => {
    if (connected) return;
    const id = showProblem("连不上服务，看到的可能不是最新内容。", () => void refresh());
    return () => hideToast(id);
  }, [connected]);
}

const TYPING = "input, textarea, [contenteditable]";

/** 补-1：Ctrl + Z 一步步往回撤。在输入框里时，只撤销打字。 */
export function useUndoKey(): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const wanted = (event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === "z";
      if (!wanted || event.repeat || event.isComposing || (event.target as Element).closest?.(TYPING)) return;
      event.preventDefault();
      undoStep();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);
}
