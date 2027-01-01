import { type CardOverview, type HitKind, localDay, type Workspace } from "@sagnex/domain";
import { useState } from "react";
import { openCard } from "@/data/route";
import { shortDay } from "@/design";
import { type IconName, OverviewCard, type OverviewCardProps } from "@/ui";
import { CardMenu } from "../shared/CardMenu";
import { CreateStreamDialog } from "../shared/CreateStreamDialog";

const HIT_ICONS: Record<HitKind, IconName> = { card: "card", stream: "flow", task: "check", note: "note" };

/** 右下角只写一样，按这个顺序：搜到的、逾期、临近、最近动过（全部-8）。 */
function newsOf({ card, hit, overdue, soon, lastActiveAt }: CardOverview): OverviewCardProps["news"] {
  if (hit) return { text: hit.text, tone: "hit", icon: HIT_ICONS[hit.kind], onOpen: () => openCard(card.id, hit.target) };
  if (overdue > 0) return { text: `${overdue} 个任务逾期`, tone: "danger" };
  if (soon > 0) return { text: `${soon} 个任务临近截止`, tone: "near" };
  return { text: `${shortDay(localDay(new Date(lastActiveAt)))} 动过`, tone: "plain" };
}

/** 卡片上显示的内容，“全部”和关系图里一样。 */
const lookOf = (view: CardOverview) => ({
  ...view.summary,
  title: view.card.title,
  about: view.card.description ?? "",
  archived: view.card.archivedAt !== null,
  tags: view.tags,
  streams: view.streams,
  links: view.links,
  news: newsOf(view),
});

const nothing = () => undefined;

/** 关系图里鼠标停留时显示的卡片。点名称打开详情，点搜到的内容直接去那里。 */
export const CardPreview = ({ view }: { view: CardOverview }) => <OverviewCard {...lookOf(view)} preview onOpen={() => openCard(view.card.id)} />;

export function CardItem({ workspace, view }: { workspace: Workspace; view: CardOverview }) {
  const { card } = view;
  const [adding, setAdding] = useState(false);
  return (
    <>
      <OverviewCard
        {...lookOf(view)}
        menu={<CardMenu workspace={workspace} card={card} onRemoved={nothing} />}
        onOpen={() => openCard(card.id)}
        first={view.streams > 0 ? { text: "添加第一个任务", onChoose: () => openCard(card.id) } : { text: "新建第一条任务流", onChoose: () => setAdding(true) }}
      />
      {adding && <CreateStreamDialog cardId={card.id} onClose={() => setAdding(false)} />}
    </>
  );
}
