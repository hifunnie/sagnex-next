import type { KeyboardEvent } from "react";

/** 件-14：正在打拼音时，回车和 Esc 是给输入法的，不触发操作。 */
export const isComposing = (event: KeyboardEvent): boolean => event.nativeEvent.isComposing;

const ARROWS = { ArrowDown: 1, ArrowUp: -1 } as const;

/** 用上下键在一组按钮之间移动，到头后从另一头继续。 */
export function moveFocus(event: KeyboardEvent<HTMLElement>, selector: string): void {
  if (isComposing(event) || !(event.key in ARROWS)) return;
  const step = ARROWS[event.key as keyof typeof ARROWS];
  const items = [...event.currentTarget.querySelectorAll<HTMLElement>(selector)];
  if (items.length === 0) return;
  event.preventDefault();
  const now = items.indexOf(document.activeElement as HTMLElement);
  const next = now < 0 && step < 0 ? items.length - 1 : (now + step + items.length) % items.length;
  items[next]?.focus();
}

const DAY_STEPS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

/** 日历里用方向键换一天或一周。 */
export function moveDay(event: KeyboardEvent<HTMLElement>): void {
  const step = DAY_STEPS[event.key];
  const days = [...event.currentTarget.querySelectorAll<HTMLElement>("button")];
  const now = days.indexOf(document.activeElement as HTMLElement);
  if (!step || now < 0) return;
  event.preventDefault();
  days[now + step]?.focus();
}

/** 一出现就把光标放进去。 */
export const focusOnShow = (el: HTMLElement | null) => el?.focus({ preventScroll: true });
