import type { BackupServices, OpenedBackup, SaveService, StoredBackup } from "@sagnex/domain";
import { createStore, useStore } from "@/base/store";
import { CommandError, onEvent, post } from "./workspace";

/** 还没读到时为 null。 */
const store = createStore<BackupServices | null>(null);

async function get<T>(path: string): Promise<T> {
  const res = await fetch(`/api/backup/services${path}`).catch(() => {
    throw new CommandError("连不上服务，请确认程序还开着。", true);
  });
  const answer = (await res.json()) as T & { error?: string };
  if (!res.ok) throw new CommandError(answer.error ?? "没有读到，请再试一次。", true);
  return answer;
}

const refresh = () => get<BackupServices>("").then(store.set, () => undefined);
onEvent("open", refresh);
onEvent("services", refresh);

/** 做一件事，结果就是最新的情况。 */
const act = async (path: string, input: object = {}) => store.set(await post<BackupServices>(`backup/services/${path}`, JSON.stringify(input)));

export const saveService = (input: SaveService) => act("save", input);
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
export const openBackup = (text: string, password: string | null) => post<OpenedBackup>("backup/services/open", JSON.stringify({ text, password }));

export const useServices = () => useStore(store);
