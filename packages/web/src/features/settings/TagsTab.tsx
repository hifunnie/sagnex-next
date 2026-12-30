import { byName, nextTagColor, type Tag, type Workspace } from "@sagnex/domain";
import { replaceFilterTag } from "@/data/overview";
import { perform } from "@/data/perform";
import type { Loaded } from "@/data/workspace";
import { AddRow, ColorDot, ColorPicker, EmptyRow, ItemRow, type ListGroup, type ListPage, Menu, RowNote, SettingGroup } from "@/ui";
import { NameInput } from "./NameInput";

const usesOf = ({ cardTags }: Workspace, id: string) => `${cardTags.filter((row) => row.tagId === id).length} 张卡片`;

/** 标签-3：合并到哪一个。 */
function mergePage(workspace: Workspace, { id, name }: Tag, others: readonly Tag[]): ListPage {
  const items = others.map((into) => ({
    id: into.id,
    text: into.name,
    hint: usesOf(workspace, into.id),
    lead: <ColorDot color={into.color} />,
    onChoose: () => void perform({ name: "merge-tags", input: { id, intoId: into.id } }, `已合并到“${into.name}”`, () => replaceFilterTag(id, into.id)),
  }));
  return { title: `把“${name}”合并到`, groups: [{ items }] };
}

function TagRow({ workspace, tag }: { workspace: Workspace; tag: Tag }) {
  const { id, name, color } = tag;
  const others = workspace.tags.filter((other) => other.id !== id).toSorted(byName);
  const groups: ListGroup[] = [
    {
      items: [
        {
          id: "merge",
          text: "合并到别的标签",
          icon: "merge",
          ...(others.length > 0 ? { next: () => mergePage(workspace, tag, others) } : { unavailable: "没有别的标签" }),
        },
      ],
    },
    {
      items: [
        {
          id: "delete",
          text: "删除标签",
          sub: "只从卡片上取下，不影响卡片",
          icon: "trash",
          danger: true,
          onChoose: () => void perform({ name: "delete-tag", input: { id } }, `标签“${name}”已删除`),
        },
      ],
    },
  ];
  return (
    <ItemRow label={name}>
      <ColorPicker
        label={`颜色：${name}`}
        value={color}
        onChange={(to) => void perform({ name: "update-tag", input: { id, from: { color }, to: { color: to } } }, "颜色已改")}
      />
      <NameInput label="标签名称" name={name} commandOf={(from, to) => ({ name: "update-tag", input: { id, from: { name: from }, to: { name: to } } })} />
      <RowNote>{usesOf(workspace, id)}</RowNote>
      <Menu label="标签操作" title={name} groups={groups} />
    </ItemRow>
  );
}

/** 设置-2：新建、改名、换色、合并、删除。 */
export function TagsTab({ workspace }: Loaded) {
  const add = (name: string) =>
    perform({ name: "create-tag", input: { id: crypto.randomUUID(), name, color: nextTagColor(workspace.tags), cardId: null } }, `已新建标签“${name}”`);
  return (
    <>
      <AddRow label="新标签的名称" action="添加" onAdd={add} />
      <SettingGroup>
        {workspace.tags.toSorted(byName).map((tag) => (
          <TagRow key={tag.id} workspace={workspace} tag={tag} />
        ))}
        {workspace.tags.length === 0 && <EmptyRow>还没有标签。标签贴在卡片上，用来分类和筛选。</EmptyRow>}
      </SettingGroup>
    </>
  );
}
