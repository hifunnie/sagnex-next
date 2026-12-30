import { buildCardGraph, type CardEdge, type CardOverview, titleOf, type Workspace } from "@sagnex/domain";
import { useMemo } from "react";
import { moveCard, setOverview, useOverview } from "@/data/overview";
import { openCard } from "@/data/route";
import { CardGrid, GraphCard, type GraphEdge, GraphMap, SectionHead } from "@/ui";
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

export function GraphView({ workspace, views }: { workspace: Workspace; views: readonly CardOverview[] }) {
  const { moved } = useOverview();
  const { edges, linked, alone } = useMemo(() => {
    // 和排序无关，换排序时卡片位置不变。
    const graph = buildCardGraph(workspace, views.map(({ card }) => card.id).toSorted());
    return { ...graph, edges: graph.edges.map(edgeOf) };
  }, [workspace, views]);
  const nodes = views
    .filter(({ card }) => linked.includes(card.id))
    .toSorted((x, y) => (x.card.id < y.card.id ? -1 : 1))
    .map((view) => {
      const { card, summary, tags } = view;
      const content = <GraphCard {...summary} title={card.title} archived={card.archivedAt !== null} tags={tags} onOpen={() => openCard(card.id)} />;
      return { id: card.id, title: card.title, content, preview: <CardPreview view={view} /> };
    });
  return (
    <>
      {nodes.length > 0 && <GraphMap nodes={nodes} edges={edges} moved={moved} onMove={moveCard} onReset={() => setOverview({ moved: new Map() })} />}
      {alone.length > 0 && (
        <section aria-label="还没有关联的卡片">
          <SectionHead title="还没有关联的卡片" count={alone.length} />
          <CardGrid>
            {views
              .filter(({ card }) => alone.includes(card.id))
              .map((view) => (
                <CardItem key={view.card.id} workspace={workspace} view={view} />
              ))}
          </CardGrid>
        </section>
      )}
    </>
  );
}
