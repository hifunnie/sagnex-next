import { type FocusCardView, latestReason, neighborsOf, notesOf, type Workspace, type Ymd } from "@sagnex/domain";
import { useNoteDraft } from "@/data/drafts";
import { openCard } from "@/data/route";
import { FocusCard, NotesPopover } from "@/ui";
import { usePick } from "./picks";

function TaskNotes({ workspace, taskId, today }: { workspace: Workspace; taskId: string; today: Ymd }) {
  const { draft, setDraft, save } = useNoteDraft("task", taskId);
  return <NotesPopover notes={notesOf(workspace, "task", taskId)} today={today} draft={draft} onDraft={setDraft} onSave={save} />;
}

export function FocusCardItem({ view, workspace, today }: { view: FocusCardView; workspace: Workspace; today: Ymd }) {
  const { card, summary, tags, streams } = view;
  const { streamIndex, taskIndex, pick } = usePick(view);
  const shown = streams[streamIndex];
  const task = shown?.tasks[taskIndex];
  if (!shown || !task) return null;
  const openTask = (id: string) => openCard(card.id, { type: "task", id });
  return (
    <FocusCard
      title={card.title}
      status={summary.status}
      done={summary.done}
      total={summary.total}
      highPriority={summary.priority === "high"}
      tags={tags}
      stream={{ title: shown.stream.title, status: shown.summary.status }}
      streamAt={{ index: streamIndex, count: streams.length, onChange: (index) => pick(streams[index]?.tasks[0]) }}
      taskAt={{ index: taskIndex, count: shown.tasks.length, onChange: (index) => pick(shown.tasks[index]) }}
      task={{ ...task, due: task.dueAt, reason: latestReason(workspace, task.id) }}
      {...neighborsOf(workspace, task.id)}
      today={today}
      notes={<TaskNotes key={task.id} workspace={workspace} taskId={task.id} today={today} />}
      onOpenCard={() => openCard(card.id)}
      onOpenTask={() => openTask(task.id)}
      onNeighbor={(id) => {
        // 能聚焦的切换过去，其他的到详情里打开（聚焦-11）。
        const target = shown.tasks.find((other) => other.id === id);
        if (target) pick(target);
        else openTask(id);
      }}
    />
  );
}
