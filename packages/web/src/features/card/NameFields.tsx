import type { AnyCommand } from "@sagnex/domain";
import { useTextDraft } from "@/data/text-drafts";
import type { Target } from "@/data/route";
import { InlineText, showProblem } from "@/ui";

/** 要改的内容和它原来的内容，按种类组成对应的操作。 */
function updateCommand({ type, id }: Target, from: object, to: object): AnyCommand {
  const input = { id, from, to };
  if (type === "card") return { name: "update-card", input };
  return type === "stream" ? { name: "update-stream", input } : { name: "update-task", input };
}

interface NameFieldsProps {
  target: Target;
  title: string | null;
  description: string | null;
  locked: boolean;
}

/** 抽屉-2：名称和说明直接改，离开输入框就保存。任务流可以没有名称。 */
export function NameFields({ target, title, description, locked }: NameFieldsProps) {
  const optional = target.type === "stream";
  const name = useTextDraft({
    id: `${target.type} ${target.id} title`,
    saved: title,
    commandOf: (from, to) => updateCommand(target, { title: from }, { title: to }),
    done: "名称已保存",
    ...(!optional && { onBlank: () => showProblem("名称不能空着，已恢复原来的名称。") }),
  });
  const about = useTextDraft({
    id: `${target.type} ${target.id} description`,
    saved: description,
    commandOf: (from, to) => updateCommand(target, { description: from }, { description: to }),
    done: "说明已保存",
  });
  return (
    <>
      <InlineText {...name} title label="名称" readOnly={locked} placeholder={optional ? "未命名任务流" : "名称"} />
      <InlineText {...about} label="说明" readOnly={locked} placeholder={locked ? "没有说明" : "添加说明"} />
    </>
  );
}
