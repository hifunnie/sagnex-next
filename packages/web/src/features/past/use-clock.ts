import { useEffect, useState, useSyncExternalStore } from "react";
import { createStore } from "@/base/store";
import type { Pace } from "./pace";

interface ClockState {
  /** null 是停在最新 */
  at: number | null;
  playing: boolean;
  /** 鼠标正停在哪个任务上看，这时画面先停住 */
  held: string | null;
  /** 直接跳到某一刻的次数。播放时慢慢走过去的不算 */
  jumps: number;
}

export interface Clock {
  start: number;
  end: number;
  playing: boolean;
  jumps: number;
  subscribe: (listener: () => void) => () => void;
  /** 现在走到哪一刻 */
  now: () => number;
  toggle: () => void;
  pause: () => void;
  /** 停在一个任务上看时先停住，移开后接着放（过去-10） */
  hold: (id: string, on: boolean) => void;
  seek: (at: number) => void;
}

/** 时间每一帧都在走，只在 select 的结果变了时才更新组件。 */
export const useClockAt = <T extends number | string>({ subscribe, now }: Clock, select: (at: number) => T): T => useSyncExternalStore(subscribe, () => select(now()));

/** 播放时间。打开时停在最新；在最新那里点播放，从头开始。快慢由 pace 决定（过去-5）。 */
export function useClock(start: number, end: number, speed: number, pace: Pace): Clock {
  const [store] = useState(() => createStore<ClockState>({ at: null, playing: false, held: null, jumps: 0 }));
  const playing = useSyncExternalStore(store.subscribe, () => store.get().playing);
  const running = useSyncExternalStore(store.subscribe, () => store.get().playing && store.get().held === null);
  const jumps = useSyncExternalStore(store.subscribe, () => store.get().jumps);
  const now = () => Math.min(end, Math.max(start, store.get().at ?? end));

  useEffect(() => {
    if (!running) return;
    let last = performance.now();
    let played = pace.secondsAt(Math.max(start, store.get().at ?? end));
    const tick = (time: number) => {
      const state = store.get();
      played += ((time - last) / 1000) * speed;
      last = time;
      if (played >= pace.total) return store.set({ ...state, at: null, playing: false });
      store.set({ ...state, at: pace.timeAt(played) });
      frame = requestAnimationFrame(tick);
    };
    let frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [store, running, start, end, speed, pace]);

  // 几百个任务都拿着这两个，所以始终是同一份。
  const [holds] = useState(() => ({
    pause: () => store.set({ ...store.get(), playing: false }),
    hold: (id: string, on: boolean) => {
      const { held } = store.get();
      if (on || held === id) store.set({ ...store.get(), held: on ? id : null });
    },
  }));
  const jump = (at: number, keepPlaying: boolean) => store.set({ ...store.get(), at: at >= end ? null : at, playing: keepPlaying, jumps: store.get().jumps + 1 });
  return {
    start,
    end,
    playing,
    jumps,
    subscribe: store.subscribe,
    now,
    toggle: () => {
      const state = store.get();
      if (!state.playing && now() >= end) jump(start, true);
      else store.set({ ...state, playing: !state.playing });
    },
    ...holds,
    seek: (at) => jump(at, false),
  };
}
