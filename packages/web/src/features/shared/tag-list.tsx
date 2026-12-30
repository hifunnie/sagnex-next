import { byName, nextTagColor, type Workspace } from "@sagnex/domain";
import { useState } from "react";
import { perform } from "@/data/perform";
import { ColorDot, type ListPage, TextField } from "@/ui";
import { FormDialog } from "./FormDialog";

/** 卡片-3：贴上、取下标签的列表，可以连着选，也可以当场新建。 */
export function tagPage(workspace: Workspace, cardId: string, onCreate: () => void): ListPage {
  const has = new Set(workspace.cardTags.filter((row) => row.cardId === cardId).map((row) => row.tagId));
  const items = workspace.tags.toSorted(byName).map(({ id, name, color }) => {
    const on = !has.has(id);
    const text = on ? `已贴上“${name}”` : `已取下“${name}”`;
    const onChoose = () => void perform({ name: "tag-card", input: { cardId, tagId: id, on } }, text);
    return { id, text: name, lead: <ColorDot color={color} />, selected: !on, onChoose };
  });
  return {
    title: "标签",
    multiple: true,
    groups: [{ items }, { items: [{ id: "create", text: "新建标签", icon: "plus", onChoose: onCreate }] }],
  };
}

/** 新建标签并贴到这张卡片上。颜色先用现在用得最少的，以后可以换（标签-1）。 */
export function CreateTagDialog({ workspace, cardId, onClose }: { workspace: Workspace; cardId: string; onClose: () => void }) {
  const [id] = useState(() => crypto.randomUUID());
  const [name, setName] = useState("");
  const submit = () =>
    perform({ name: "create-tag", input: { id, name, color: nextTagColor(workspace.tags), cardId } }, `已新建并贴上“${name.trim()}”`, onClose);
  return (
    <FormDialog title="新建标签" action="新建" ready={name.trim() !== ""} onSubmit={submit} onClose={onClose}>
      <TextField label="名称" value={name} onChange={setName} />
    </FormDialog>
  );
}
