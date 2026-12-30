import { type CardDetail, cardLinksOf, notesOf, type Workspace } from "@sagnex/domain";
import { openCard } from "@/data/route";
import { Chip, Hero, IconButton, PriorityChip, StatusChip, TagChip } from "@/ui";

/** 详情-1：名称、说明、状态、进度、优先级、标签、关联数、备注数。只有名称旁的笔能打开抽屉。 */
export function CardHero({ workspace, detail: { card, summary, tags } }: { workspace: Workspace; detail: CardDetail }) {
  const locked = card.archivedAt !== null;
  const open = () => openCard(card.id, { type: "card", id: card.id }, !locked);
  const links = cardLinksOf(workspace, card.id).length;
  const notes = notesOf(workspace, "card", card.id).length;
  return (
    <Hero title={card.title} about={card.description} edit={<IconButton icon={locked ? "eye" : "edit"} label={locked ? "查看卡片" : "编辑卡片"} onClick={open} />}>
      <StatusChip status={summary.status} />
      {summary.total > 0 && (
        <Chip>
          {summary.done}/{summary.total} 完成
        </Chip>
      )}
      {summary.priority && summary.priority !== "normal" && <PriorityChip priority={summary.priority} />}
      {tags.map((tag) => (
        <TagChip key={tag.id} {...tag} />
      ))}
      {links > 0 && <Chip>关联 {links}</Chip>}
      {notes > 0 && <Chip>备注 {notes}</Chip>}
    </Hero>
  );
}
