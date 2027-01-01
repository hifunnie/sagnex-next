import type { AnyCommand } from "@sagnex/domain";
import { useState } from "react";
import { perform } from "@/data/perform";
import { TextField } from "@/ui";
import { FormDialog } from "../shared/FormDialog";

/** 先后和关联的说明最多写多少字。 */
export const MAX_ABOUT = 140;

export interface AboutDialogProps {
  title: string;
  label: string;
  value: string | null;
  /** 写好的说明怎么保存。空的是 null */
  commandFor: (to: string | null) => AnyCommand;
  onClose: () => void;
}

/** 改先后或关联的说明（详情-27）。 */
export function AboutDialog({ title, label, value, commandFor, onClose }: AboutDialogProps) {
  const [text, setText] = useState(value ?? "");
  const submit = () => perform(commandFor(text.trim() || null), `${title}已保存`, onClose);
  return (
    <FormDialog title={title} action="保存" onSubmit={submit} onClose={onClose}>
      {(onEnter) => <TextField label={label} value={text} onChange={setText} maxLength={MAX_ABOUT} onEnter={onEnter} />}
    </FormDialog>
  );
}
