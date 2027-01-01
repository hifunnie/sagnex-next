import type { AddService, BackupRules, BackupServices, EditService, LoginOffer, LoginState, OpenedBackup, ServiceRules, StartLogin, StoredBackup } from "@sagnex/domain";
import { createStore, useStore } from "@/base/store";
import { saveAs } from "./backup";
import { onEvent } from "./live";
import { CommandError, post } from "./workspace";

/** 还没读到时为 null。 */
const store = createStore<BackupServices | null>(null);

async function read(path: string): Promise<Response> {
  const res = await fetch(`/api/backup/services${path}`).catch(() => {
    throw new CommandError("连不上服务，请确认程序还开着。", true);
  });
  if (res.ok) return res;
  const { error } = (await res.json()) as { error?: string };
  throw new CommandError(error ?? "没有读到，请再试一次。", true);
}
const get = async <T>(path: string) => (await (await read(path)).json()) as T;

const refresh = () => get<BackupServices>("").then(store.set, () => undefined);
onEvent("open", refresh);
onEvent("services", refresh);

/** 做一件事，结果就是最新的情况。 */
const act = async (path: string, input: object = {}) => store.set(await post<BackupServices>(`backup/services/${path}`, JSON.stringify(input)));

export const addService = (input: AddService) => act("add", input);
export const startLogin = (input: StartLogin) => post<LoginOffer>("backup/services/login", JSON.stringify(input));
export const loginState = (id: string) => get<LoginState>(`/login/${id}`);
/** 没成功也不要紧：过期后自己会作废。 */
export const cancelLogin = () => void post("backup/services/login/cancel", "{}").catch(() => undefined);
export const editService = (id: string, input: EditService) => act(`${id}/edit`, input);
export const setServiceRules = (id: string, input: ServiceRules) => act(`${id}/rules`, input);
/** 换成这样的规则，会多删几份。 */
export const previewRules = async (id: string, rules: BackupRules) => (await post<{ removed: number }>(`backup/services/${id}/preview`, JSON.stringify(rules))).removed;
export const setBackupPassword = (password: string) => act("password", { password });
/** 立即备份。没送成时抛出原因。 */
export async function runService(id: string): Promise<void> {
  await act(`${id}/run`);
  const problem = store.get()?.services.find((service) => service.id === id)?.problem;
  if (problem) throw new CommandError(`${problem.text}。`, false);
}
export const testService = (id: string) => act(`${id}/test`);
export const turnService = (id: string, on: boolean) => act(`${id}/turn`, { on });
export const removeService = (id: string) => act(`${id}/remove`);

export const listBackups = async (id: string) => (await get<{ backups: StoredBackup[] }>(`/${id}/backups`)).backups;
export const fetchBackup = (id: string, name: string, password: string | null) =>
  post<OpenedBackup>(`backup/services/${id}/fetch`, JSON.stringify({ name, password }));
/** 备份-41：原样存成一个文件。 */
export const downloadStored = async (id: string, name: string) => saveAs(await (await read(`/${id}/file?name=${encodeURIComponent(name)}`)).blob(), name);
export const deleteBackups = (id: string, names: readonly string[]) => act(`${id}/delete`, { names });
export const pinBackup = (id: string, name: string, on: boolean) => act(`${id}/pin`, { name, on });
export const openBackup = (text: string, password: string | null) => post<OpenedBackup>("backup/services/open", JSON.stringify({ text, password }));

export const useServices = () => useStore(store);
