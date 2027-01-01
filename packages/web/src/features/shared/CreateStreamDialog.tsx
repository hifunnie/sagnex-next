import { useRef, useState } from "react";
import { perform } from "@/data/perform";
import { openCard } from "@/data/route";
import { TextArea, TextField } from "@/ui";
import { FormDialog } from "./FormDialog";

/** 一行一个任务，空行不算。 */
const titlesIn = (text: string) => text.split("\n").map((line) => line.trim()).filter(Boolean);

/** 顶-5：新建任务流，可以接着写几个没有先后的任务，一起保存、一起撤销。 */
export function CreateStreamDialog({ cardId, onClose }: { cardId: string; onClose: () => void }) {
  const [id] = useState(() => crypto.randomUUID());
  const [title, setTitle] = useState("");
  const [lines, setLines] = useState("");
  const tasks = useRef<HTMLDivElement>(null);
  const ready = title.trim() !== "";
  const startLines = () => tasks.current?.querySelector("textarea")?.focus();
  const submit = () => {
    const rows = titlesIn(lines).map((text) => ({ id: crypto.randomUUID(), title: text }));
    return perform({ name: "create-stream", input: { id, cardId, title, description: null, tasks: rows } }, "任务流已新建", () => {
      onClose();
      openCard(cardId, { type: "stream", id });
    });
  };
  return (
    <FormDialog title="新建任务流" action="新建" ready={ready} onSubmit={submit} onClose={onClose}>
      <TextField label="名称" value={title} onChange={setTitle} placeholder="例如：云南准备" onEnter={startLines} />
      <div ref={tasks}>
        <TextArea label="任务，一行一个，没有先后，可以不写" value={lines} onChange={setLines} />
      </div>
    </FormDialog>
  );
}
