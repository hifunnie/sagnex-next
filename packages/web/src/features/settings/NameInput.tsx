import type { AnyCommand } from "@sagnex/domain";
import { useTextEdit } from "@/data/text-edit";
import { InlineTitle, showProblem } from "@/ui";

/** 列表里的名称，直接改，离开就保存，不能空着。 */
export function NameInput({ label, name, commandOf }: { label: string; name: string; commandOf: (from: string, to: string) => AnyCommand }) {
  const edit = useTextEdit({
    saved: name,
    commandOf: (from, to) => commandOf(from ?? "", to ?? ""),
    done: "名称已保存",
    onBlank: () => showProblem("名称不能空着，已恢复原来的名称。"),
  });
  return <InlineTitle {...edit} small label={label} />;
}
