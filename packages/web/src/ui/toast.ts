import { createStore } from "@/base/store";

/** 件-9：带撤销的停 6 秒，普通提示停 2.4 秒。说明问题的也停 6 秒，来得及看完。 */
export const TOAST_MS = { undo: 6000, plain: 2400 } as const;

export interface Toast {
  id: number;
  text: string;
  /** 有它时显示“撤销”按钮 */
  onUndo: (() => void) | null;
  /** 红色，说明出了什么问题 */
  problem: boolean;
  /** 有它时显示“重试”按钮，一直留着，直到重试或关掉（补-7） */
  onRetry: (() => void) | null;
}

export const toastStore = createStore<Toast | null>(null);

let timer: ReturnType<typeof setTimeout> | undefined;
let left = 0;
let startedAt = 0;
let nextId = 1;

/** 关掉提示。写了 id 时，只关那一条。 */
export function hideToast(id: number | null = null): void {
  if (id !== null && toastStore.get()?.id !== id) return;
  clearTimeout(timer);
  toastStore.set(null);
}

/** 鼠标离开后，从剩下的时间接着算。 */
export function resumeToast(): void {
  clearTimeout(timer);
  if (left === Infinity) return;
  startedAt = Date.now();
  timer = setTimeout(() => hideToast(), left);
}

/** 鼠标放上去时停住，不消失。 */
export function pauseToast(): void {
  clearTimeout(timer);
  left -= Date.now() - startedAt;
}

function show(toast: Omit<Toast, "id">, ms: number): number {
  const id = nextId++;
  toastStore.set({ ...toast, id });
  left = ms;
  resumeToast();
  return id;
}

/** 底部提示，同一时间只有一条，新的代替旧的。 */
export function showToast(text: string, onUndo: (() => void) | null = null): number {
  return show({ text, onUndo, problem: false, onRetry: null }, onUndo ? TOAST_MS.undo : TOAST_MS.plain);
}

/** 说明出了什么问题，能重试的带“重试”。返回它的编号，问题解决后可以关掉。 */
export function showProblem(text: string, onRetry: (() => void) | null = null): number {
  return show({ text, onUndo: null, problem: true, onRetry }, onRetry ? Infinity : TOAST_MS.undo);
}
