import { byName, pickedTags, pickTag, tagNamed, type TagPick, type Workspace } from "@sagnex/domain";
import { useState } from "react";
import { perform } from "@/data/perform";
import { openCard } from "@/data/route";
import { NewTag, Stack, TagChoices, TextArea, TextField } from "@/ui";
import { FormDialog } from "./FormDialog";

/** 顶-4：新建卡片，完成后直接打开它。 */
export function CreateCardDialog({ workspace, onClose }: { workspace: Workspace; onClose: () => void }) {
  const [id] = useState(() => crypto.randomUUID());
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [pick, setPick] = useState<TagPick>({ chosen: [], added: [] });
  const [tagName, setTagName] = useState("");
  // 名称写了还没按回车的，也算加上。
  const withWritten = () => pickTag(workspace.tags, pick, crypto.randomUUID(), tagName);
  const tags = [...workspace.tags.toSorted(byName), ...pick.added.filter(({ name }) => !tagNamed(workspace.tags, name))];
  const ready = title.trim() !== "";
  const addTag = () => {
    setPick(withWritten());
    setTagName("");
  };
  const submit = () => {
    const input = { id, title, description: description.trim() || null, ...pickedTags(workspace.tags, withWritten()) };
    return perform({ name: "create-card", input }, "卡片已新建", () => {
      onClose();
      openCard(id);
    });
  };
  return (
    <FormDialog title="新建卡片" action="新建并打开" ready={ready} onSubmit={submit} onClose={onClose}>
      <TextField label="名称" value={title} onChange={setTitle} placeholder="一件事，或一个主题" />
      <TextArea label="说明，可以不写" value={description} onChange={setDescription} />
      <Stack label="标签">
        <TagChoices tags={tags} value={pickedTags(workspace.tags, pick).tagIds} onChange={(chosen) => setPick({ ...pick, chosen })}>
          <NewTag text={tagName} onText={setTagName} onAdd={addTag} />
        </TagChoices>
      </Stack>
    </FormDialog>
  );
}
