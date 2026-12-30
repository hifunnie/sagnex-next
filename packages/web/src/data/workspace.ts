import type { AnyCommand, Settings, Workspace } from "@sagnex/domain";
import { createStore, useStore } from "@/base/store";

export interface Loaded {
  workspace: Workspace;
  settings: Settings;
}

interface State {
  /** 还没读到时为 null */
  data: Loaded | null;
  connected: boolean;
  /** 程序已经更新，这个页面还是旧的（补-10） */
  outdated: boolean;
}

export const workspaceStore = createStore<State>({ data: null, connected: true, outdated: false });
let latest = 0;
/** 已经读到，或者正在读的，至少是第几版 */
let expected = { version: 0, reading: Promise.resolve() };

/** 至少要读到第 version 版。做完一次操作，回答和通知都会说到同一版，只读一遍。 */
export function refreshTo(version: number): Promise<void> {
  if (expected.version < version) expected = { version, reading: refresh() };
  return expected.reading;
}

/** 重新读取全部数据。同时有几次读取时，只用最后一次的结果。 */
export async function refresh(): Promise<void> {
  const ticket = ++latest;
  try {
    const res = await fetch("/api/workspace");
    if (!res.ok) throw new Error(`读取失败：${res.status}`);
    const data = (await res.json()) as Loaded;
    if (ticket === latest) workspaceStore.set({ ...workspaceStore.get(), data, connected: true });
  } catch {
    // 没读到，下次再说到这一版时要重新读。
    expected = { version: 0, reading: Promise.resolve() };
    if (ticket === latest) workspaceStore.set({ ...workspaceStore.get(), connected: false });
  }
}

type Listener = () => unknown;
const listeners: { event: "open" | "services"; run: Listener }[] = [];

/** 刚连上，或备份服务有变化时要做什么。 */
export const onEvent = (event: "open" | "services", run: Listener) => void listeners.push({ event, run });

/** 连上服务：先读一次，之后每次收到通知再读。返回断开的方法。 */
export function connect(): () => void {
  const source = new EventSource("/api/changes");
  source.addEventListener("open", () => {
    // 程序可能重新启动过，版本从头数起。
    expected = { version: 0, reading: Promise.resolve() };
    void refresh();
  });
  source.addEventListener("change", ({ data }: MessageEvent<string>) => void refreshTo(Number(data)));
  for (const { event, run } of listeners) source.addEventListener(event, () => void run());
  let build: string | null = null;
  source.addEventListener("heartbeat", ({ data }: MessageEvent<string>) => {
    build ??= data;
    if (build !== data) workspaceStore.set({ ...workspaceStore.get(), outdated: true });
  });
  // 浏览器会自动重连，连上后会再次触发 open。
  source.addEventListener("error", () => workspaceStore.set({ ...workspaceStore.get(), connected: false }));
  return () => source.close();
}

/** 操作没有成功。message 可以直接显示。 */
export class CommandError extends Error {
  /** 再试一次可能会成功。不符合规则时再试也没用 */
  readonly retryable: boolean;
  constructor(message: string, retryable: boolean) {
    super(message);
    this.retryable = retryable;
  }
}

const FIRST_SERVER_ERROR = 500;

/** 提交内容给服务。body 是 JSON 文字；失败时抛出 CommandError。 */
export async function post<T extends object>(path: string, body: string): Promise<T> {
  const res = await fetch(`/api/${path}`, { method: "POST", headers: { "content-type": "application/json" }, body }).catch(() => {
    throw new CommandError("连不上服务，这次改动还没有保存。", true);
  });
  const answer = (await res.json().catch(() => ({ error: "保存时出错了。" }))) as T | { error: string };
  if ("error" in answer) throw new CommandError(answer.error, res.status >= FIRST_SERVER_ERROR);
  return answer;
}

/** 提交一个操作。返回撤销用的编号，没有变化时为 null。 */
export async function runCommand({ name, input }: AnyCommand): Promise<string | null> {
  const { undo, version } = await post<{ undo: string | null; version: number }>(`commands/${name}`, JSON.stringify(input));
  await refreshTo(version);
  return undo;
}

export const useWorkspaceState = () => useStore(workspaceStore);
