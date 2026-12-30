import { Refusal, type Tag, tagKey, type Workspace } from "@sagnex/domain";

export function findTag(workspace: Workspace, id: string): Tag {
  const tag = workspace.tags.find((row) => row.id === id);
  if (!tag) throw new Refusal("这个标签已经不在了。");
  return tag;
}

/** 和别的标签重名时拒绝，不分大小写和多余空格。 */
export function refuseSameName(workspace: Workspace, name: string, ownId: string): void {
  const same = workspace.tags.find((row) => row.id !== ownId && tagKey(row.name) === tagKey(name));
  if (same) throw new Refusal(`已经有标签“${same.name}”了。`);
}
