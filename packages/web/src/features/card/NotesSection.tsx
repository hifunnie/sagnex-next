import { type Note, notesOf, type Workspace, type Ymd } from "@sagnex/domain";
import { useState } from "react";
import { useNewNote } from "@/data/new-note";
import { perform } from "@/data/perform";
import type { Target } from "@/data/route";
import { Button, DrawerSection, IconButton, Inline, NotesBox, TextArea } from "@/ui";
import { FormDialog } from "../shared/FormDialog";

function EditNoteDialog({ note, onClose }: { note: Note; onClose: () => void }) {
  const [text, setText] = useState(note.content);
  const submit = () => {
    const to = text.trim();
    if (to !== note.content) return perform({ name: "update-note", input: { id: note.id, from: note.content, to } }, "备注已修改", onClose);
    onClose();
    return Promise.resolve(true);
  };
  return (
    <FormDialog title="修改备注" action="保存" ready={text.trim() !== ""} onSubmit={submit} onClose={onClose}>
      <TextArea label="内容" value={text} onChange={setText} onSubmit={() => void (text.trim() && submit())} />
    </FormDialog>
  );
}

/** 备注-1 到 备注-3，抽屉-9。 */
export function NotesSection({ workspace, target, today, locked }: { workspace: Workspace; target: Target; today: Ymd; locked: boolean }) {
  const writer = useNewNote(target.type, target.id);
  const [editing, setEditing] = useState<string | null>(null);
  const notes = notesOf(workspace, target.type, target.id);
  const edited = notes.find((note) => note.id === editing);
  const remove = (id: string) => {
    const note = notes.find((row) => row.id === id);
    if (note) void perform({ name: "delete-note", input: { id, rev: note.rev } }, "备注已删除");
  };
  const write = !locked && writer.text === null && (
    <Button small icon="edit" onClick={writer.start}>
      写备注
    </Button>
  );
  return (
    <DrawerSection title="备注" count={notes.length} action={write}>
      <NotesBox
        notes={notes}
        today={today}
        writer={writer}
        {...(!locked && {
          actions: ({ id }: { id: string }) => (
            <Inline>
              <IconButton icon="edit" label="修改备注" onClick={() => setEditing(id)} />
              <IconButton icon="trash" label="删除备注" onClick={() => remove(id)} />
            </Inline>
          ),
        })}
      />
      {edited && <EditNoteDialog note={edited} onClose={() => setEditing(null)} />}
    </DrawerSection>
  );
}
