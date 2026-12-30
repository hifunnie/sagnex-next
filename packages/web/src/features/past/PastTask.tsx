import { localDay, type PastStatus, softLinksOf, type Task, taskUntil, titleOf, type Workspace } from "@sagnex/domain";
import { openCard } from "@/data/route";
import { formatMoment, STATUS_TEXT } from "@/design";
import { Button, DrawerSection, Hint, Icon, NoteList, PopoverBody, RecordRow, StatusMark } from "@/ui";

export const PastTaskHead = ({ task, status }: { task: Task; status: PastStatus }) => (
  <>
    <StatusMark status={status ?? "empty"} plain />
    {task.title}
  </>
);

/** 过去-10：截至当时的状态变化和备注。要改，去原卡片。 */
export function PastTask({ workspace, task, status, cardId, at }: { workspace: Workspace; task: Task; status: PastStatus; cardId: string; at: string }) {
  const { events, notes } = taskUntil(workspace, task.id, at);
  const links = softLinksOf(workspace, { type: "task", id: task.id }).filter(({ link }) => link.createdAt <= at);
  const today = localDay(new Date(at));
  const card = workspace.cards.find((row) => row.id === cardId);
  return (
    <PopoverBody
      foot={
        <Button small onClick={() => openCard(cardId, { type: "task", id: task.id })}>
          去原卡片看
        </Button>
      }
    >
      <Hint>
        {card?.title} · 截至 {today}
      </Hint>
      {events.map(({ id, toStatus, occurredAt, batchId, desc }) => (
        <RecordRow key={id} lead={<StatusMark status={toStatus} plain />} title={STATUS_TEXT[toStatus]} when={`${formatMoment(occurredAt, today)}${batchId ? " · 一起暂停" : ""}`}>
          {desc && <p>{desc}</p>}
        </RecordRow>
      ))}
      {events.length === 0 && <Hint>{status ? "还没有开始" : "这时还没有这个任务"}</Hint>}
      {links.length > 0 && (
        <DrawerSection title="关联" count={links.length}>
          {links.map(({ link, target, place }) => (
            <RecordRow key={link.id} lead={<Icon name="link" small />} title={titleOf(place)} when={target.type === "card" ? "" : place.card.title}>
              {link.description && <p>{link.description}</p>}
            </RecordRow>
          ))}
        </DrawerSection>
      )}
      {notes.length > 0 && (
        <DrawerSection title="备注" count={notes.length}>
          <NoteList notes={notes} today={today} bare />
        </DrawerSection>
      )}
    </PopoverBody>
  );
}
