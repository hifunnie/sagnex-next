import { breaksWithout, joiningLinks, partsWithout, type Task, type Workspace } from "@sagnex/domain";
import { useState } from "react";
import { perform } from "@/data/perform";
import { Hint, Menu, Options } from "@/ui";
import { FormDialog } from "../shared/FormDialog";
import { lossText, needsWarning } from "../shared/removal";

interface TaskMenuProps {
  workspace: Workspace;
  task: Task;
  onRemoved: () => void;
}

type Rest = "join" | "split";

const REST_OPTIONS = [
  { value: "join", text: "接上", about: "前一步直接连到后一步" },
  { value: "split", text: "断开", about: "拆成几条任务流" },
] as const;

function removeTask({ workspace, task, onRemoved }: TaskMenuProps, rest: Rest): Promise<boolean> {
  const parts = partsWithout(workspace, task.id);
  const joins = rest === "join" && joiningLinks(workspace, task.id, "").length > 0;
  const text = parts > 1 && !joins ? `任务已删除，拆成 ${parts} 条任务流` : "任务已删除";
  return perform({ name: "delete-task", input: { id: task.id, rest } }, text, onRemoved);
}

/** 抽屉-10：说明会删掉多少；会断开时选接上还是断开，默认接上。 */
function DeleteTaskDialog({ onClose, ...props }: TaskMenuProps & { onClose: () => void }) {
  const { workspace, task } = props;
  const [rest, setRest] = useState<Rest>("join");
  const breaks = breaksWithout(workspace, task.id);
  // 只有前一步或只有后一步时没有可接的，只会断开，就不用选。
  const canJoin = joiningLinks(workspace, task.id, "").length > 0;
  const loss = lossText(workspace, "task", task.id);
  return (
    <FormDialog title="删除任务" action="删除" kind="danger-fill" onSubmit={() => removeTask(props, rest)} onClose={onClose}>
      <p>
        删除“{task.title}”{loss && `，会一起删掉 ${loss}`}。
      </p>
      {breaks && canJoin && <Options label="它前后的任务怎么办？" value={rest} options={REST_OPTIONS} onChange={setRest} />}
      {breaks && !canJoin && <Hint>删除后，剩下的任务会拆成 {partsWithout(workspace, task.id)} 条任务流。</Hint>}
    </FormDialog>
  );
}

export function TaskMenu(props: TaskMenuProps) {
  const { workspace, task } = props;
  const [asking, setAsking] = useState(false);
  const start = () => {
    if (needsWarning(workspace, "task", task.id) || breaksWithout(workspace, task.id)) setAsking(true);
    else void removeTask(props, "join");
  };
  return (
    <>
      <Menu label="任务操作" groups={[{ items: [{ id: "remove", text: "删除", icon: "trash", danger: true, onChoose: start }] }]} />
      {asking && <DeleteTaskDialog {...props} onClose={() => setAsking(false)} />}
    </>
  );
}
