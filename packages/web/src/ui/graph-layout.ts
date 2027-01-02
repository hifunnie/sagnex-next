import { packRows, type Point, type Size } from "./pack";

export interface GraphEnds {
  a: string;
  b: string;
}

/** 代价：线越短越好，更要避免线交叉、线从别的卡片下面穿过。 */
const COST = { crossing: 3, through: 8 };
const MAX_SWEEPS = 12;
/** 卡片越多，反复的次数越少，免得等太久 */
const MAX_WORK = 12_000;
/** 判断线有没有穿过卡片时，卡片占格子的一半多一点 */
const HALF = 0.42;

const turn = (a: Point, b: Point, c: Point) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
const crosses = (a: Point, b: Point, c: Point, d: Point) => turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0;

/** 线段 a-b 有没有穿过放在 at 的卡片。 */
function passes(a: Point, b: Point, at: Point): boolean {
  // 多数卡片离这条线很远，先排除，省去后面的计算。
  if (at.x < Math.min(a.x, b.x) - HALF || at.x > Math.max(a.x, b.x) + HALF) return false;
  if (at.y < Math.min(a.y, b.y) - HALF || at.y > Math.max(a.y, b.y) + HALF) return false;
  const corner = (x: number, y: number) => ({ x: at.x + x * HALF, y: at.y + y * HALF });
  return crosses(a, b, corner(-1, -1), corner(1, 1)) || crosses(a, b, corner(-1, 1), corner(1, -1));
}

/** 连在一起的卡片分成一组，每组从关联最多的开始，一圈圈往外排。 */
function groupsOf(ids: readonly string[], edges: readonly GraphEnds[]): string[][] {
  const next = new Map(ids.map((id) => [id, new Set<string>()]));
  for (const { a, b } of edges) {
    next.get(a)?.add(b);
    next.get(b)?.add(a);
  }
  const degree = (id: string) => next.get(id)?.size ?? 0;
  const seen = new Set<string>();
  const groups: string[][] = [];
  for (const start of ids.toSorted((a, b) => degree(b) - degree(a))) {
    if (seen.has(start)) continue;
    const group = new Set([start]);
    // 遍历 Set 时新加入的元素也会被访问到。
    for (const id of group) next.get(id)?.forEach((other) => group.add(other));
    group.forEach((id) => seen.add(id));
    groups.push([...group]);
  }
  return groups;
}

/** 每张卡片（按序号）现在放在哪个格子。 */
type Cells = Point[];
type Link = readonly [number, number];

const NOWHERE = { x: 0, y: 0 };

const share = ([a, b]: Link, [c, d]: Link) => a === c || a === d || b === c || b === d;

/** 一条线的代价：长度、从别的卡片下面穿过、和别的线交叉。 */
function linkCost(link: Link, cells: Cells, links: readonly Link[]): number {
  const [a, b] = link;
  const [from, to] = [cells[a] ?? NOWHERE, cells[b] ?? NOWHERE];
  let cost = Math.hypot(from.x - to.x, from.y - to.y);
  for (const [index, cell] of cells.entries()) if (index !== a && index !== b && passes(from, to, cell)) cost += COST.through;
  for (const other of links) {
    if (!share(link, other) && crosses(from, to, cells[other[0]] ?? NOWHERE, cells[other[1]] ?? NOWHERE)) cost += COST.crossing;
  }
  return cost;
}

/** 一张卡片放在现在的位置，要付多少代价。 */
function costOf(card: number, cells: Cells, links: readonly Link[]): number {
  const at = cells[card] ?? NOWHERE;
  let cost = 0;
  for (const link of links) {
    if (link.includes(card)) cost += linkCost(link, cells, links);
    else if (passes(cells[link[0]] ?? NOWHERE, cells[link[1]] ?? NOWHERE, at)) cost += COST.through;
  }
  return cost;
}

/** 卡片不多时，换几种列数都排一遍，挑代价最小的：只排一种，有时换不出更好的。 */
const FEW = 20;

function placeGroup(ids: readonly string[], edges: readonly GraphEnds[], most: number, aspect: number): Cells {
  const links = edges.map(({ a, b }): Link => [ids.indexOf(a), ids.indexOf(b)]);
  const fit = Math.max(2, Math.min(most, Math.ceil(Math.sqrt(ids.length * aspect))));
  const tries = ids.length > FEW ? [fit] : [fit, fit - 1, fit + 1].filter((columns) => columns === fit || (columns >= 2 && columns <= most));
  const cost = (cells: Cells) => links.reduce((sum, link) => sum + linkCost(link, cells, links), 0);
  return tries.map((columns) => placeIn(columns, ids, links)).reduce((best, next) => (cost(next) < cost(best) - 1e-9 ? next : best));
}

/** 一组卡片放进格子：先依次放好，再反复试着换到更好的格子，直到不能更好。 */
function placeIn(columns: number, ids: readonly string[], links: readonly Link[]): Cells {
  const rows = Math.ceil(ids.length / columns) + 1;
  const slots = Array.from({ length: columns * rows }, (_, index) => ({ x: index % columns, y: Math.floor(index / columns) }));
  const cells = slots.slice(0, ids.length);
  const sweeps = Math.max(1, Math.floor(MAX_WORK / ids.length ** 2));

  /** 换到 slot，那里有卡片就对调。没有变好就退回去。 */
  const improve = (card: number, slot: Point): boolean => {
    const from = cells[card];
    if (!from || from === slot) return false;
    const other = cells.indexOf(slot);
    const cost = () => costOf(card, cells, links) + (other < 0 ? 0 : costOf(other, cells, links));
    const put = (mine: Point, theirs: Point) => {
      cells[card] = mine;
      if (other >= 0) cells[other] = theirs;
    };
    const before = cost();
    put(slot, from);
    if (cost() < before - 1e-9) return true;
    put(from, slot);
    return false;
  };
  for (let sweep = 0; sweep < Math.min(sweeps, MAX_SWEEPS); sweep += 1) {
    let changed = false;
    for (const card of ids.keys()) for (const slot of slots) changed = improve(card, slot) || changed;
    if (!changed) break;
  }
  return cells;
}

/** 图的外框里留多少边 */
const EDGE = 12;

export interface GraphSizes {
  card: Size;
  /** 两张卡片之间至少隔多远 */
  gap: Size;
  /** 图能用的地方。高度只用来决定往宽里还是往高里排 */
  frame: Size;
}

/** 算出关系图里每张卡片的左上角。同样的内容每次结果相同，卡片一定不重叠；一屏放不下时会超出外框。 */
export function layoutGraph(ids: readonly string[], edges: readonly GraphEnds[], { card, gap, frame }: GraphSizes): Map<string, Point> {
  const step = { x: card.width + gap.width, y: card.height + gap.height };
  const most = Math.floor((frame.width - 2 * EDGE + gap.width) / step.x);
  const aspect = frame.width / step.x / (frame.height / step.y);
  const groups = groupsOf(ids, edges).map((group) => {
    const inGroup = new Set(group);
    const cells = placeGroup(group, edges.filter((edge) => inGroup.has(edge.a)), most, aspect);
    const [left, top] = [Math.min(...cells.map((cell) => cell.x)), Math.min(...cells.map((cell) => cell.y))];
    const size = {
      width: (Math.max(...cells.map((cell) => cell.x)) - left + 1) * step.x,
      height: (Math.max(...cells.map((cell) => cell.y)) - top + 1) * step.y,
    };
    return { group, cells, left, top, size };
  });
  const { points } = packRows(groups.map(({ size }) => size), frame.width / frame.height, 0, frame.width - 2 * EDGE + gap.width);
  const spots = groups.flatMap(({ group, cells, left, top }, index) => {
    const origin = points[index] ?? NOWHERE;
    return cells.map((cell, at) => ({ id: group[at] ?? "", x: origin.x + (cell.x - left) * step.x, y: origin.y + (cell.y - top) * step.y }));
  });
  // 左右放到中间，上面从头开始：图有多高就占多高（关系图-7）。
  const wide = Math.max(0, ...spots.map((spot) => spot.x)) + card.width;
  const left = Math.max(EDGE, Math.round((frame.width - wide) / 2));
  return new Map(spots.map((spot) => [spot.id, { x: left + spot.x, y: EDGE + spot.y }]));
}
