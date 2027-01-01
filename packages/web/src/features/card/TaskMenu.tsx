import { joiningLinks, type Task, type Workspace } from "@sagnex/domain";
import { useState } from "react";
import { perform } from "@/data/perform";
import { Menu, Options } from "@/ui";
import { FormDialog } from "../shared/FormDialog";
import { lossText, needsWarning } from "../shared/removal";

interface TaskMenuProps {
  workspace: Workspace;
  task: Task;
  onRemoved: () => void;
}

type Rest = "join" | "cut";

const REST_OPTIONS = [
  { value: "join", text: "接上", about: "前一步直接连到后一步" },
  { value: "cut", text: "断开", about: "去掉先后，仍在这条任务流里" },
] as const;

const removeTask = ({ task, onRemoved }: TaskMenuProps, rest: Rest): Promise<boolean> =>
  perform({ name: "delete-task", input: { id: task.id, rest } }, "任务已删除", onRemoved);

/** 前面和后面都有任务，删除后要选接上还是断开（任务-6）。 */
const isBetween = ({ workspace, task }: TaskMenuProps) => joiningLinks(workspace, task.id, "").length > 0;

/** 抽屉-10：说明会删掉多少；夹在中间时选接上还是断开，默认接上。 */
function DeleteTaskDialog({ onClose, ...props }: TaskMenuProps & { onClose: () => void }) {
  const { workspace, task } = props;
  const [rest, setRest] = useState<Rest>("join");
  const loss = lossText(workspace, "task", task.id);
  return (
    <FormDialog title="删除任务" action="删除" kind="danger-fill" onSubmit={() => removeTask(props, rest)} onClose={onClose}>
      <p>
        删除“{task.title}”{loss && `，会一起删掉 ${loss}`}。
      </p>
      {isBetween(props) && <Options label="它前后的任务怎么办？" value={rest} options={REST_OPTIONS} onChange={setRest} />}
    </FormDialog>
  );
}

export function TaskMenu(props: TaskMenuProps) {
  const { workspace, task } = props;
  const [asking, setAsking] = useState(false);
  const start = () => {
    if (needsWarning(workspace, "task", task.id) || isBetween(props)) setAsking(true);
    else void removeTask(props, "join");
  };
  return (
    <>
      <Menu label="任务操作" groups={[{ items: [{ id: "remove", text: "删除", icon: "trash", danger: true, onChoose: start }] }]} />
      {asking && <DeleteTaskDialog {...props} onClose={() => setAsking(false)} />}
    </>
  );
}
