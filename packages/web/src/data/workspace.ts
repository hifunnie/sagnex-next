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
  /** 不能进来的原因，能进来时为 null（部署-7） */
  refused: string | null;
}

export const workspaceStore = createStore<State>({ data: null, connected: true, outdated: false, refused: null });
let latest = 0;
/** 已经读到，或者正在读的，至少是第几版 */
let expected = { version: 0, reading: Promise.resolve() };

/** 至少要读到第 version 版。做完一次操作，回答和通知都会说到同一版，只读一遍。 */
export function refreshTo(version: number): Promise<void> {
  if (expected.version < version) expected = { version, reading: refresh() };
  return expected.reading;
}

const NOT_LOGGED_IN = 401;

/** 服务说不能进来时，记下原因，页面上不再显示内容。 */
async function noteRefusal(res: Response): Promise<boolean> {
  if (res.status !== NOT_LOGGED_IN) return false;
  const { error } = (await res.json().catch(() => ({}))) as { error?: string };
  latest += 1;
  workspaceStore.set({ data: null, connected: true, outdated: false, refused: error ?? "没能确认你是谁，请重新打开。" });
  return true;
}

/** 连着的情况有变化。 */
export const setLive = (change: Partial<Pick<State, "connected" | "outdated">>) => workspaceStore.set({ ...workspaceStore.get(), ...change });
/** 程序可能重新启动过，版本从头数起。 */
export const forgetVersion = () => void (expected = { version: 0, reading: Promise.resolve() });

/** 重新读取全部数据。同时有几次读取时，只用最后一次的结果。 */
export async function refresh(): Promise<void> {
  const ticket = ++latest;
  try {
    const res = await fetch("/api/workspace");
    if (await noteRefusal(res)) return;
    if (!res.ok) throw new Error(`读取失败：${res.status}`);
    const data = (await res.json()) as Loaded;
    if (ticket === latest) workspaceStore.set({ ...workspaceStore.get(), data, connected: true, refused: null });
  } catch {
    // 没读到，下次再说到这一版时要重新读。
    forgetVersion();
    if (ticket === latest) setLive({ connected: false });
  }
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
/** 转发的服务找不到 Sagnex */
const NOT_BEHIND = [502, 503, 504];
const NOT_REACHED = "连不上服务，这次改动还没有保存。";

/** 提交内容给服务。body 是 JSON 文字；失败时抛出 CommandError。 */
export async function post<T extends object>(path: string, body: string): Promise<T> {
  const res = await fetch(`/api/${path}`, { method: "POST", headers: { "content-type": "application/json" }, body }).catch(() => {
    throw new CommandError(NOT_REACHED, true);
  });
  if (NOT_BEHIND.includes(res.status)) throw new CommandError(NOT_REACHED, true);
  if (await noteRefusal(res.clone())) throw new CommandError("这台设备现在不能使用 Sagnex，这次改动没有保存。", false);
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
