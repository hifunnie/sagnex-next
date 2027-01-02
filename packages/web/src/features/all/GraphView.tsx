import { buildCardGraph, type CardEdge, type CardOverview, overviewOf, titleOf, type Workspace } from "@sagnex/domain";
import { useMemo } from "react";
import { moveCard, setOverview, useOverview } from "@/data/overview";
import { openCard } from "@/data/route";
import { Button, CardGrid, FindCount, GraphCard, type GraphEdge, GraphMap, type GraphNode, SectionHead } from "@/ui";
import { CardItem, CardPreview } from "./CardItem";

/** 点线后列出具体是哪几项有关（关系图-4）。点一项，打开它在前一张卡片里的那一端。 */
function edgeOf({ id, a, b, links }: CardEdge): GraphEdge {
  const [first] = links;
  const title = first ? first.ends.map(({ place }) => `“${place.card.title}”`).join("和") : "";
  const items = links.map(({ link, ends: [one, two] }) => {
    const notes = [link.description ?? "没有说明", (one.place.archived || two.place.archived) && "已归档"];
    return {
      id: link.id,
      icon: "link" as const,
      text: `${titleOf(one.place)} — ${titleOf(two.place)}`,
      sub: notes.filter(Boolean).join(" · "),
      onChoose: () => openCard(a, one.target),
    };
  });
  return { id, a, b, count: links.length, title, groups: [{ items }] };
}

/** 上面一行：有几张，几张是因为有关联才画的；拖过以后才有“重新排布”（关系图-5、关系图-6）。 */
function GraphCount({ cards, around, moved }: { cards: number; around: number; moved: boolean }) {
  return (
    <FindCount>
      共 {cards} 张卡片{around > 0 && `，另有 ${around} 张不符合筛选、但有关联，变淡显示`}
      {moved && (
        <Button small icon="arrange" onClick={() => setOverview({ moved: new Map() })}>
          重新排布
        </Button>
      )}
    </FindCount>
  );
}

const nodeOf = (view: CardOverview, quiet: boolean): GraphNode => {
  const { card, summary, tags } = view;
  const content = <GraphCard {...summary} title={card.title} archived={card.archivedAt !== null} tags={tags} outside={quiet} onOpen={() => openCard(card.id)} />;
  return { id: card.id, title: card.title, content, preview: <CardPreview view={view} />, quiet };
};

export function GraphView({ workspace, views, today }: { workspace: Workspace; views: readonly CardOverview[]; today: string }) {
  const { moved } = useOverview();
  const { edges, nodes, around, alone } = useMemo(() => {
    const graph = buildCardGraph(workspace, views.map(({ card }) => card.id));
    const inside = views.filter(({ card }) => graph.linked.includes(card.id)).map((view) => nodeOf(view, false));
    const outside = overviewOf(workspace, graph.around, today).map((view) => nodeOf(view, true));
    return {
      edges: graph.edges.map(edgeOf),
      // 和排序无关，换排序时卡片位置不变。
      nodes: [...inside, ...outside].toSorted((x, y) => (x.id < y.id ? -1 : 1)),
      around: outside.length,
      alone: views.filter(({ card }) => graph.alone.includes(card.id)),
    };
  }, [workspace, views, today]);
  return (
    <>
      <GraphCount cards={views.length} around={around} moved={nodes.some(({ id }) => moved.has(id))} />
      {nodes.length > 0 && <GraphMap nodes={nodes} edges={edges} moved={moved} onMove={moveCard} />}
      {alone.length > 0 && (
        <section aria-label="和别的卡片没有关联">
          <SectionHead title="和别的卡片没有关联" count={alone.length} />
          <CardGrid>
            {alone.map((view) => (
              <CardItem key={view.card.id} workspace={workspace} view={view} />
            ))}
          </CardGrid>
        </section>
      )}
    </>
  );
}
