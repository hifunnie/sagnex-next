import { createStore } from "./store";

/** 件-9：带撤销的停 6 秒，普通提示停 2.4 秒。 */
export const TOAST_MS = { undo: 6000, plain: 2400 } as const;

export interface Toast {
  id: number;
  text: string;
  /** 有它时显示“撤销”按钮 */
  onUndo: (() => void) | null;
}

export const toastStore = createStore<Toast | null>(null);

let timer: ReturnType<typeof setTimeout> | undefined;
let left = 0;
let startedAt = 0;
let nextId = 1;

export function hideToast(): void {
  clearTimeout(timer);
  toastStore.set(null);
}

/** 鼠标离开后，从剩下的时间接着算。 */
export function resumeToast(): void {
  clearTimeout(timer);
  startedAt = Date.now();
  timer = setTimeout(hideToast, left);
}

/** 鼠标放上去时停住，不消失。 */
export function pauseToast(): void {
  clearTimeout(timer);
  left -= Date.now() - startedAt;
}

/** 底部提示，同一时间只有一条，新的代替旧的。 */
export function showToast(text: string, onUndo: (() => void) | null = null): void {
  toastStore.set({ id: nextId++, text, onUndo });
  left = onUndo ? TOAST_MS.undo : TOAST_MS.plain;
  resumeToast();
}
