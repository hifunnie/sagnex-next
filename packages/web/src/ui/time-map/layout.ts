import { type Box, type FlowLink, layoutFlow } from "../flow-layout";
import type { Point, Size } from "../pack";

export interface MapCard {
  id: string;
  title: string;
  /** 每条任务流里的任务和先后 */
  lanes: readonly { ids: readonly string[]; links: readonly FlowLink[] }[];
}

export interface Bounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface MapNode extends Point {
  id: string;
  cardId: string;
  /** 同一行左右两边的任务。名称不能盖住它们 */
  beside: { id: string; away: number }[];
  /** 离底的左右边有多远。名称不能伸到外面 */
  inside: number;
  /** 离上下最近的一行有多远 */
  apart: number;
}

export interface MapWire {
  from: string;
  to: string;
  points: Point[];
}

export interface MapPlot {
  id: string;
  title: string;
  ids: string[];
  /** 底的边缘，依次连起来是一圈柔和的线 */
  edge: Point[];
  titleAt: Point;
  bounds: Bounds;
}

/** 每样东西放在哪里。只由卡片和先后决定，和时间无关（过去-2）。 */
export interface TimeLayout {
  plots: MapPlot[];
  nodes: ReadonlyMap<string, MapNode>;
  wires: MapWire[];
}

const DOT = 12;
const GAPS = { x: 112, y: 44 };
const LANE_GAP = 62;
/** 底比里面的任务多出多少。上面留出卡片名称的位置 */
const AROUND = { x: 98, top: 108, bottom: 58 };
const MIN_WIDTH = 260;
const TITLE = { x: 58, y: 46 };
const PLOT_GAP = 26;
/** 任务上下错开一点，线才有墨迹的弧度 */
const SWAY = 5;
const MAX_COLUMNS = 8;
const CURVE_STEPS = 22;
/** 上下相差不到这么多，算同一行 */
const SAME_ROW = 40;

const middle = (box: Box): Point => ({ x: box.left + box.width / 2, y: box.top + box.height / 2 });

/** 同一个编号每次得到同样的数，-1 到 1。 */
function steady(id: string): number {
  let sum = 7;
  for (const letter of id) sum = (sum * 31 + letter.charCodeAt(0)) % 9973;
  return (sum / 9973) * 2 - 1;
}

/** 依次经过几个点的弧线，拆成一小段一小段，才能画出流到一半的样子。 */
function curve(stops: readonly Point[]): Point[] {
  const points = stops.slice(0, 1);
  stops.slice(1).forEach((to, index) => {
    const from = stops[index] as Point;
    const pull = (to.x - from.x) / 2;
    for (let step = 1; step <= CURVE_STEPS; step += 1) {
      const u = step / CURVE_STEPS;
      const v = 1 - u;
      const [a, b, c, d] = [v * v * v, 3 * v * v * u, 3 * v * u * u, u * u * u];
      points.push({ x: a * from.x + b * (from.x + pull) + c * (to.x - pull) + d * to.x, y: (a + b) * from.y + (c + d) * to.y });
    }
  });
  return points;
}

interface Block extends Size {
  card: MapCard;
  spots: (Point & { id: string })[];
  wires: MapWire[];
}

/** 一张卡片自己里面怎么放，从 0 开始量。 */
function blockOf(card: MapCard): Block {
  const spots: Block["spots"] = [];
  const wires: MapWire[] = [];
  let top = AROUND.top;
  let widest = 0;
  for (const { ids, links } of card.lanes) {
    const flow = layoutFlow(ids.map((id) => ({ id, width: DOT, height: DOT })), links, GAPS);
    const move = ({ x, y }: Point, sway = 0) => ({ x: x + AROUND.x, y: y + top + sway * SWAY });
    const placed = new Map([...flow.boxes].map(([id, box]) => [id, { id, ...move(middle(box), steady(id)) }]));
    spots.push(...placed.values());
    for (const { link, boxes } of flow.routes) {
      const stops = [placed.get(link.from) as Point, ...boxes.slice(1, -1).map((box) => move(middle(box))), placed.get(link.to) as Point];
      wires.push({ ...link, points: curve(stops) });
    }
    top += flow.height + LANE_GAP;
    widest = Math.max(widest, flow.width);
  }
  return { card, spots, wires, width: Math.max(MIN_WIDTH, widest + AROUND.x * 2), height: top - LANE_GAP + AROUND.bottom };
}

/** 一圈柔和的边：沿长方形取点，轻轻推开，再抹平几遍。始终不超出这块长方形。 */
function softEdge({ left, top, right, bottom }: Bounds, seed: number): Point[] {
  const inset = 10;
  const corners = [[left + inset, top + inset], [right - inset, top + inset], [right - inset, bottom - inset], [left + inset, bottom - inset]] as const;
  let edge = corners.flatMap(([ax, ay], index) => {
    const [bx, by] = corners[(index + 1) % corners.length] as (typeof corners)[number];
    const count = Math.max(2, Math.round(Math.hypot(bx - ax, by - ay) / 38));
    return Array.from({ length: count }, (_, step) => ({ x: ax + ((bx - ax) * step) / count, y: ay + ((by - ay) * step) / count }));
  });
  edge = edge.map(({ x, y }, index) => ({ x: x + Math.sin(index * 0.55 + seed) * 9, y: y + Math.cos(index * 0.47 + seed) * 8 }));
  for (let round = 0; round < 5; round += 1) {
    edge = edge.map((point, index) => {
      const before = edge.at(index - 1) as Point;
      const after = edge[(index + 1) % edge.length] as Point;
      return { x: (before.x + point.x * 2 + after.x) / 4, y: (before.y + point.y * 2 + after.y) / 4 };
    });
  }
  return edge;
}

/** 分成几列，每次放进最矮的一列。 */
function inColumns(blocks: readonly Block[], count: number): Size & { at: Map<Block, Point> } {
  const columns = Array.from({ length: count }, () => ({ blocks: [] as Block[], width: 0, height: -PLOT_GAP }));
  for (const block of blocks) {
    const column = columns.reduce((low, next) => (next.height < low.height ? next : low));
    column.blocks.push(block);
    column.width = Math.max(column.width, block.width);
    column.height += block.height + PLOT_GAP;
  }
  const height = Math.max(0, ...columns.map((column) => column.height));
  const at = new Map<Block, Point>();
  let left = 0;
  for (const column of columns) {
    // 矮的那几列把空隙匀开，上下对得更齐。
    const spare = (height - column.height) / (column.blocks.length + 1);
    let top = spare;
    for (const block of column.blocks) {
      at.set(block, { x: left + (column.width - block.width) / 2, y: top });
      top += block.height + PLOT_GAP + spare;
    }
    left += column.width + PLOT_GAP;
  }
  return { at, width: left - PLOT_GAP, height };
}

/** 选一个列数，让整体最接近窗口的形状，这样缩放后最大。 */
function arrange(blocks: readonly Block[], aspect: number): Map<Block, Point> {
  const sorted = blocks.toSorted((a, b) => b.width * b.height - a.width * a.height);
  const tries = Array.from({ length: Math.min(MAX_COLUMNS, blocks.length) }, (_, index) => inColumns(sorted, index + 1));
  const need = ({ width, height }: Size) => Math.max(width / aspect, height);
  return tries.reduce((best, next) => (need(next) < need(best) ? next : best)).at;
}

function neighbours(spots: Block["spots"], me: Block["spots"][number]): MapNode["beside"] {
  const row = spots.filter((other) => other.id !== me.id && Math.abs(other.y - me.y) < SAME_ROW);
  return row.map(({ id, x }) => ({ id, away: Math.abs(x - me.x) }));
}

function rowGap(spots: Block["spots"], me: Point): number {
  return Math.min(...spots.map(({ y }) => Math.abs(y - me.y)).filter((away) => away >= SAME_ROW));
}

export function layoutTime(cards: readonly MapCard[], aspect: number): TimeLayout {
  const blocks = cards.map(blockOf);
  const places = blocks.length > 0 ? arrange(blocks, aspect) : new Map<Block, Point>();
  const nodes = new Map<string, MapNode>();
  const wires: MapWire[] = [];
  const plots = blocks.map((block) => {
    const { x, y } = places.get(block) as Point;
    const { card, spots, width, height } = block;
    const move = (point: Point) => ({ x: point.x + x, y: point.y + y });
    for (const spot of spots) nodes.set(spot.id, { id: spot.id, cardId: card.id, ...move(spot), beside: neighbours(spots, spot), inside: Math.min(spot.x, width - spot.x), apart: rowGap(spots, spot) });
    wires.push(...block.wires.map((wire) => ({ ...wire, points: wire.points.map(move) })));
    const bounds = { left: x, top: y, right: x + width, bottom: y + height };
    return { id: card.id, title: card.title, ids: spots.map((spot) => spot.id), edge: softEdge(bounds, steady(card.id) * 3), titleAt: move(TITLE), bounds };
  });
  return { plots, nodes, wires };
}

/** 整体，或者只算一张卡片，占了多大一块。 */
export function boundsOf({ plots }: TimeLayout, cardId: string | null): Bounds {
  const some = plots.filter((plot) => cardId === null || plot.id === cardId).map((plot) => plot.bounds);
  return {
    left: Math.min(...some.map((box) => box.left)),
    top: Math.min(...some.map((box) => box.top)),
    right: Math.max(...some.map((box) => box.right)),
    bottom: Math.max(...some.map((box) => box.bottom)),
  };
}
