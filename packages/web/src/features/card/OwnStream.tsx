import { splitGroup, type Stream, type Task, type Workspace } from "@sagnex/domain";
import { useState } from "react";
import { perform } from "@/data/perform";
import { openCard } from "@/data/route";
import { Button, DrawerSection, Icon, LinkRow, TextField } from "@/ui";
import { FormDialog } from "../shared/FormDialog";

/** 写名称，默认用这个任务的名称，并写明一起移走几个（流-5）。 */
function SplitDialog({ task, count, onClose }: { task: Task; count: number; onClose: () => void }) {
  const [id] = useState(() => crypto.randomUUID());
  const [title, setTitle] = useState(task.title);
  const submit = () => perform({ name: "split-stream", input: { id, taskId: task.id, title } }, `已单独成一条“${title.trim()}”`, onClose);
  return (
    <FormDialog title="单独成一条任务流" action="确定" ready={title.trim() !== ""} onSubmit={submit} onClose={onClose}>
      <TextField label="任务流名称" value={title} onChange={setTitle} />
      <p>{count > 1 ? `“${task.title}”和跟它连在一起的，一共 ${count} 个任务移过去。` : `只有“${task.title}”移过去。`}</p>
    </FormDialog>
  );
}

/** 抽屉-11：所在的任务流，可以单独拿出来。 */
export function OwnStream({ workspace, task, stream, locked }: { workspace: Workspace; task: Task; stream: Stream; locked: boolean }) {
  const [asking, setAsking] = useState(false);
  const group = splitGroup(workspace, task.id);
  const alone = workspace.tasks.every((row) => row.streamId !== stream.id || row.id === task.id);
  const why = alone ? "这条任务流里只有它" : "先断开前一步或后一步";
  const split = (
    <Button small disabled={!group} onClick={() => setAsking(true)}>
      单独成一条
    </Button>
  );
  return (
    <DrawerSection title="所在的任务流" action={!locked && (group ? split : <span data-tip={why}>{split}</span>)}>
      <LinkRow lead={<Icon name="flow" />} text={stream.title ?? "未命名任务流"} {...(!locked && !group && { sub: `${why}，才能单独成一条` })} onOpen={() => openCard(stream.cardId, { type: "stream", id: stream.id })} />
      {asking && group && <SplitDialog task={task} count={group.length} onClose={() => setAsking(false)} />}
    </DrawerSection>
  );
}
