import { type AddService, type BackupRules, DEFAULT_BACKUP_RULES, DEFAULT_SETTINGS } from "@sagnex/domain";
import { sampleWorkspace } from "@sagnex/domain/testing";
import type { Login, Store } from "putget";
import { expect, vi } from "vitest";
import { temporaryFolder, testLogs } from "../testing.ts";
import { makeBackup } from "./backup-file.ts";
import { BackupKeeper } from "./keeper.ts";
import type { Remote } from "./service-book.ts";
import { openServiceStore } from "./service-store.ts";

export const PASSWORD = "我的备份密码 2027";
/** 2027 年 1 月的某一天 */
export const day = (n: number, hour = 9, minute = 0) => new Date(2027, 0, n, hour, minute);
export const BACKUP = makeBackup(sampleWorkspace(), DEFAULT_SETTINGS, day(1).toISOString());

/** 一种假的服务：东西放在内存里，可以让它出错，也记下调用过几次。 */
function fakeCloud() {
  const files = new Map<string, Buffer>();
  const state = { problem: null as Error | null, puts: 0, spoil: false, content: BACKUP, opened: [] as Record<string, string>[], asked: [] as Record<string, string>[], finish: (() => Promise.resolve("凭证-1")) as Login["finish"] };
  const act = <T>(work: () => T) => (state.problem ? Promise.reject(state.problem) : Promise.resolve(work()));
  const place: Store = {
    put: (name, content) => {
      state.puts += 1;
      return act(() => void files.set(name, state.spoil && !name.endsWith(".tmp") ? content.subarray(1) : content));
    },
    list: () => act(() => [...files.keys()].map((name) => ({ name, bytes: files.get(name)!.length, unfinished: name.endsWith(".part") }))),
    get: (name) => act(() => files.get(name)!),
    remove: (name) => act(() => void files.delete(name)),
  };
  const secret = { id: "token", label: "密码", kind: "secret", required: true, initial: "" } as const;
  const remote: Remote = {
    listServices: () => [
      { id: "cloud", name: "假网盘", about: "测试用", online: true, fields: [{ id: "url", label: "地址", kind: "address", required: true, initial: "" }, secret] },
      { id: "signed", name: "要登录的", about: "测试用", online: true, fields: [{ id: "client", label: "客户端", kind: "text", required: true, initial: "" }, secret, { id: "login", label: "登录", kind: "login", required: true, initial: "" }] },
    ],
    placeOf: (_, { url = "" }) => url,
    openStore: (_, values) => {
      state.opened.push({ ...values });
      return place;
    },
    startLogin: (_, values, signal) => {
      signal.throwIfAborted();
      state.asked.push({ ...values });
      return Promise.resolve({ url: "https://login.example", code: "ABCD", expiresAt: day(1), finish: state.finish });
    },
  };
  return { files, state, remote };
}

/** 一个用假服务的备份管理，和常用的几个动作。 */
export function start(folder = temporaryFolder()) {
  const cloud = fakeCloud();
  const onChange = vi.fn();
  const store = openServiceStore(folder);
  const logs = testLogs(folder);
  const keeper = new BackupKeeper({ store, dataFolder: folder, makeBackup: () => cloud.state.content, onChange, remote: cloud.remote, logs });
  const form = (change: Partial<AddService> = {}): AddService => ({
    kind: "cloud", name: "网盘", encrypted: false, rules: DEFAULT_BACKUP_RULES, values: { url: "https://a.example", token: "秘密口令" }, password: null, ...change,
  });
  /** 改几条备份规则 */
  const setRules = (id: string, change: Partial<BackupRules>) => keeper.setRules(id, { encrypted: false, rules: { ...view(id).rules, ...change }, password: null });
  /** 加一个服务，等刚启用的那一次送完。 */
  const add = async (change: Partial<AddService> = {}) => {
    await keeper.add(form(change));
    await settled();
    return keeper.view().services.at(-1)!.id;
  };
  const settled = () => vi.waitFor(() => expect(keeper.view().services.some(({ busy }) => busy)).toBe(false));
  const view = (id: string) => keeper.view().services.find((service) => service.id === id)!;
  /** 自己添加的，不算“这台电脑” */
  const added = () => keeper.view().services.slice(1);
  return { ...cloud, added, folder, store, keeper, logs, form, setRules, add, settled, view, onChange };
}
