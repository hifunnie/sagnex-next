import { countsOf, type RestorePreview, tagKey, type Workspace } from "../../packages/domain/src/index.ts";
import { makeBackup, readBackup } from "../../packages/server/src/backup/backup-file.ts";
import { demoWorkspace } from "./seed.ts";

/**
 * 把各种场景的模拟数据加进正在运行的程序，原有的内容不变。
 * 走的是“从备份恢复”，所以加之前会自动备份，想去掉时恢复那份备份就行。
 */
const URL = "http://127.0.0.1:4320";

/** 两份合成一份。同名的标签用原来的。 */
function merge(old: Workspace, demo: Workspace): Workspace {
  const known = new Map(old.tags.map((tag) => [tagKey(tag.name), tag.id]));
  const idOf = new Map(demo.tags.map((tag) => [tag.id, known.get(tagKey(tag.name)) ?? tag.id]));
  const mapped = (id: string) => idOf.get(id) ?? id;
  const added: Workspace = {
    ...demo,
    tags: demo.tags.filter((tag) => mapped(tag.id) === tag.id),
    cardTags: demo.cardTags.map((row) => ({ ...row, tagId: mapped(row.tagId) })),
    savedFilters: demo.savedFilters.map((row) => ({ ...row, filter: { ...row.filter, tagIds: row.filter.tagIds.map(mapped) } })),
  };
  return Object.fromEntries(Object.entries(old).map(([name, rows]) => [name, [...rows, ...added[name as keyof Workspace]]])) as unknown as Workspace;
}

async function post<T>(path: string, body: string): Promise<T> {
  const res = await fetch(`${URL}/api/${path}`, { method: "POST", headers: { origin: URL, "content-type": "application/json" }, body });
  if (!res.ok) throw new Error(await res.text());
  return (await res.json()) as T;
}

const { workspace, settings } = readBackup(await (await fetch(`${URL}/api/backup`)).text());
const demo = demoWorkspace();
if (workspace.cards.some((card) => demo.cards.some(({ id }) => id === card.id))) throw new Error("模拟数据已经加过了。");
const text = makeBackup(merge(workspace, demo), settings, new Date().toISOString());
const { now, file, stamp } = await post<RestorePreview>("backup/check", text);
const { savedTo } = await post<{ savedTo: string }>(`backup/restore?stamp=${encodeURIComponent(stamp)}`, text);
console.log("原来：", now, "\n加了：", countsOf(demo), "\n现在：", file, `\n原来的内容备份在：${savedTo}`);
