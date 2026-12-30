import { buildCardDetail, type Task, type TaskPlace, type Workspace } from "@sagnex/domain";
import { ListPopover, type ListGroup, PickButton, StatusMark } from "@/ui";

const isSame = (a: TaskPlace, b: TaskPlace) => JSON.stringify(a) === JSON.stringify(b);

const NEW_STREAM = "单独一条新的任务流";

/** 任务-1：新任务放在哪里。 */
export function PlacePicker({ workspace, cardId, value, onChange }: {
  workspace: Workspace;
  cardId: string;
  value: TaskPlace;
  onChange: (place: TaskPlace) => void;
}) {
  const detail = buildCardDetail(workspace, cardId);
  const lanes = [...(detail?.streams ?? []), ...(detail?.finished ?? [])];
  const item = (id: string, text: string, place: TaskPlace) => ({ id, text, selected: isSame(place, value), onChoose: () => onChange(place) });
  const taskItems = (kind: "after" | "before") =>
    lanes.flatMap(({ tasks }) =>
      tasks.map((task: Task) => ({ ...item(`${kind} ${task.id}`, task.title, { kind, taskId: task.id }), lead: <StatusMark status={task.status} /> })),
    );
  const groups: ListGroup[] = [
    {
      items: [
        { ...item("new", NEW_STREAM, { kind: "new-stream", cardId }), icon: "plus" },
        ...lanes
          .filter(({ tasks }) => tasks.length === 0)
          .map(({ stream }) => ({ ...item(stream.id, `放进“${stream.title ?? "未命名任务流"}”`, { kind: "empty-stream", streamId: stream.id }), icon: "flow" as const })),
      ],
    },
    { title: "接在某个任务后面", items: taskItems("after") },
    { title: "放在某个任务前面", items: taskItems("before") },
  ];
  const chosen = groups.flatMap(({ items }) => items).find(({ selected }) => selected)?.text ?? NEW_STREAM;
  const text = { "new-stream": chosen, "empty-stream": chosen, after: `接在“${chosen}”后面`, before: `放在“${chosen}”前面` }[value.kind];
  return (
    <ListPopover
      title="放在哪里"
      wide
      groups={groups}
      {...(lanes.some(({ tasks }) => tasks.length > 0) && { search: "搜索任务" })}
      trigger={(props) => (
        <PickButton {...props} label="放在哪里">
          {text}
        </PickButton>
      )}
    />
  );
}
