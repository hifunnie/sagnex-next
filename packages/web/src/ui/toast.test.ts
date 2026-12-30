import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { hideToast, pauseToast, resumeToast, showToast, toastStore } from "./toast";

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  hideToast();
  vi.useRealTimers();
});

it("件-9 普通提示 2.4 秒，带撤销的 6 秒", () => {
  showToast("已保存");
  vi.advanceTimersByTime(2399);
  expect(toastStore.get()?.text).toBe("已保存");
  vi.advanceTimersByTime(1);
  expect(toastStore.get()).toBeNull();

  showToast("已改为“已完成”", () => {});
  vi.advanceTimersByTime(5999);
  expect(toastStore.get()).not.toBeNull();
  vi.advanceTimersByTime(1);
  expect(toastStore.get()).toBeNull();
});

it("件-9 鼠标放上去不消失，离开后接着算剩下的时间", () => {
  showToast("任务已删除", () => {});
  vi.advanceTimersByTime(4000);
  pauseToast();
  vi.advanceTimersByTime(60_000);
  expect(toastStore.get()).not.toBeNull();
  resumeToast();
  vi.advanceTimersByTime(1999);
  expect(toastStore.get()).not.toBeNull();
  vi.advanceTimersByTime(1);
  expect(toastStore.get()).toBeNull();
});
