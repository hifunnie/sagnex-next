import { type CardDetail, cardLinksOf, notesOf, type Workspace } from "@sagnex/domain";
import { openCard } from "@/data/route";
import { Button, Chip, Hero, IconButton, PriorityChip, StatusChip, TagChip } from "@/ui";

/** 详情-1：名称、说明、状态、进度、优先级、标签、关联数、备注数。 */
export function CardHero({ workspace, detail: { card, summary, tags } }: { workspace: Workspace; detail: CardDetail }) {
  const open = (edit = false) => openCard(card.id, { type: "card", id: card.id }, edit);
  return (
    <Hero
      title={card.title}
      about={card.description}
      edit={card.archivedAt === null && <IconButton icon="edit" label="修改名称和说明" onClick={() => open(true)} />}
    >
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
      <Button small icon="link" onClick={() => open()}>
        关联 {cardLinksOf(workspace, card.id).length}
      </Button>
      <Button small icon="note" onClick={() => open()}>
        备注 {notesOf(workspace, "card", card.id).length}
      </Button>
    </Hero>
  );
}
