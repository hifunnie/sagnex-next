import type { SoftLink, Workspace } from "../model/workspace.ts";
import { createPlacer, type Place } from "../rules/place.ts";
import { linkEnds, type Target } from "../rules/soft-links.ts";

export interface EdgeEnd {
  target: Target;
  place: Place;
}

/** 两张卡片之间的全部软关联，合成图上的一条线，不分方向（关系图-2）。a 和 b 是两张卡片的编号。 */
export interface CardEdge {
  id: string;
  a: string;
  b: string;
  /** 每个关联的两端，在 a 里的在前 */
  links: { link: SoftLink; ends: [EdgeEnd, EdgeEnd] }[];
}

export interface CardGraph {
  edges: CardEdge[];
  /** 彼此有关联的卡片，画在图上 */
  linked: string[];
  /** 不符合筛选，但和上面的卡片有关联，变淡画出来（关系图-6） */
  around: string[];
  /** 和别的卡片没有关联的，放在图下面 */
  alone: string[];
}

/** 关系图（关系图-1）。cardIds 是符合筛选条件的卡片。一条线至少有一头是它们（关系图-6）。 */
export function buildCardGraph(ws: Workspace, cardIds: readonly string[]): CardGraph {
  const placeOf = createPlacer(ws);
  const wanted = new Set(cardIds);
  const edges = new Map<string, CardEdge>();
  for (const link of ws.softLinks) {
    const [one, two] = linkEnds(link).map((target) => ({ target, place: placeOf(target.type, target.id) }));
    if (!one?.place || !two?.place || one.place.card === two.place.card) continue;
    const ends = [one, two].toSorted((x, y) => ((x.place?.card.id ?? "") < (y.place?.card.id ?? "") ? -1 : 1)) as [EdgeEnd, EdgeEnd];
    const [a, b] = [ends[0].place.card.id, ends[1].place.card.id];
    if (!wanted.has(a) && !wanted.has(b)) continue;
    const id = `${a} ${b}`;
    const edge = edges.get(id) ?? { id, a, b, links: [] };
    edge.links.push({ link, ends });
    edges.set(id, edge);
  }
  const touched = new Set([...edges.values()].flatMap(({ a, b }) => [a, b]));
  return {
    edges: [...edges.values()],
    linked: cardIds.filter((id) => touched.has(id)),
    around: [...touched].filter((id) => !wanted.has(id)).toSorted(),
    alone: cardIds.filter((id) => !touched.has(id)),
  };
}
