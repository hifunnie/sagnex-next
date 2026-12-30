import { byName, type Workspace } from "@sagnex/domain";
import { useState } from "react";
import { perform } from "@/data/perform";
import { openCard } from "@/data/route";
import { Stack, TagChoices, TextArea, TextField } from "@/ui";
import { FormDialog } from "./FormDialog";

/** 顶-4：新建卡片，完成后直接打开它。 */
export function CreateCardDialog({ workspace, onClose }: { workspace: Workspace; onClose: () => void }) {
  const [id] = useState(() => crypto.randomUUID());
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [tagIds, setTagIds] = useState<string[]>([]);
  const ready = title.trim() !== "";
  const submit = () =>
    perform({ name: "create-card", input: { id, title, description: description.trim() || null, tagIds } }, "卡片已新建", () => {
      onClose();
      openCard(id);
    });
  return (
    <FormDialog title="新建卡片" action="新建并打开" ready={ready} onSubmit={submit} onClose={onClose}>
      <TextField label="名称" value={title} onChange={setTitle} placeholder="一件事，或一个主题" />
      <TextArea label="说明，可以不写" value={description} onChange={setDescription} />
      {workspace.tags.length > 0 && (
        <Stack label="标签">
          <TagChoices tags={workspace.tags.toSorted(byName)} value={tagIds} onChange={setTagIds} />
        </Stack>
      )}
    </FormDialog>
  );
}
