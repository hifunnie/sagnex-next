import { connectedGroups } from "@sagnex/domain";

export interface FlowItem {
  id: string;
  width: number;
  height: number;
}

export interface FlowLink {
  from: string;
  to: string;
  /** 先后的说明，在线的中间加一个圆点 */
  about?: string | null;
}

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
  /** 所在那一列的左右边。比列窄的内容放在列的正中 */
  column: { left: number; right: number };
}

export interface FlowLayout {
  boxes: Map<string, Box>;
  /** 每条线依次经过的位置。中间经过的是留出来的空位，所以线不会压在任务上（详情-3） */
  routes: { link: FlowLink; boxes: Box[] }[];
  /** 没有前一步的，都在第一列，从上到下。任务流的节点连到它们（详情-17） */
  starts: Box[];
  width: number;
  height: number;
}

export interface FlowGaps {
  x: number;
  y: number;
}

/** 线要隔着一列穿过去时，在那一列留的空位有多高。 */
const HOLE_HEIGHT = 16;
const SWEEPS = 6;

/** 每一项在第几列：前面的一定在左边，没有前一步的都在第一列（详情-3）。 */
function columnsOf(items: readonly FlowItem[], links: readonly FlowLink[]): Map<string, number> {
  const columns = new Map(items.map(({ id }) => [id, 0]));
  const at = (id: string) => columns.get(id) ?? 0;
  for (let round = 0; round < items.length; round += 1) {
    const late = links.filter(({ from, to }) => at(to) <= at(from));
    if (late.length === 0) break;
    for (const { from, to } of late) columns.set(to, Math.max(at(to), at(from) + 1));
  }
  return columns;
}

/** 隔着几列的线，在中间每一列占一个空位。 */
function addHoles(items: readonly FlowItem[], links: readonly FlowLink[]) {
  const columns = columnsOf(items, links);
  const layers: FlowItem[][] = [];
  const add = (item: FlowItem, column: number) => (layers[column] ??= []).push(item);
  for (const item of items) add(item, columns.get(item.id) ?? 0);
  const chains = links.map((link) => {
    const chain = [link.from];
    const end = columns.get(link.to) ?? 0;
    for (let column = (columns.get(link.from) ?? 0) + 1; column < end; column += 1) {
      const id = `hole ${link.from} ${link.to} ${column}`;
      add({ id, width: 0, height: HOLE_HEIGHT }, column);
      chain.push(id);
    }
    return { link, chain: [...chain, link.to] };
  });
  return { layers: Array.from(layers, (layer) => layer ?? []), chains };
}

/** 每一列里从上到下的次序：来回调整几遍，尽量和相连的靠近，线就少交叉。 */
function arrange(layers: readonly FlowItem[][], chains: readonly { chain: readonly string[] }[]): FlowItem[][] {
  const steps = chains.flatMap(({ chain }) => chain.slice(1).map((to, index) => ({ from: chain[index] ?? "", to })));
  const before = Map.groupBy(steps, (step) => step.to);
  const after = Map.groupBy(steps, (step) => step.from);
  const height = new Map<string, number>();
  const measure = (layer: readonly FlowItem[]) => layer.forEach(({ id }, index) => height.set(id, (index + 0.5) / layer.length));
  const rows = layers.map((layer) => [...layer]);
  rows.forEach(measure);
  const wish = (id: string, forward: boolean) => {
    const near = forward ? before.get(id)?.map((step) => step.from) : after.get(id)?.map((step) => step.to);
    if (!near) return height.get(id) ?? 0;
    return near.reduce((sum, other) => sum + (height.get(other) ?? 0), 0) / near.length;
  };
  for (let sweep = 0; sweep < SWEEPS; sweep += 1) {
    const forward = sweep % 2 === 0;
    for (const layer of forward ? rows : rows.toReversed()) {
      const wishes = new Map(layer.map(({ id }) => [id, wish(id, forward)]));
      layer.sort((a, b) => (wishes.get(a.id) ?? 0) - (wishes.get(b.id) ?? 0));
      measure(layer);
    }
  }
  return rows;
}

/** 连在一起的一组放在哪里、线怎么走。整体从左到右，每一列上下居中。 */
function layoutGroup(items: readonly FlowItem[], links: readonly FlowLink[], gaps: FlowGaps): FlowLayout {
  const { layers, chains } = addHoles(items, links);
  const rows = arrange(layers, chains);
  const heightOf = (layer: readonly FlowItem[]) => layer.reduce((sum, item) => sum + item.height, (layer.length - 1) * gaps.y);
  const height = Math.max(0, ...rows.map(heightOf));
  const all = new Map<string, Box>();
  let left = 0;
  for (const layer of rows) {
    const wide = Math.max(0, ...layer.map((item) => item.width));
    const column = { left, right: left + wide };
    let top = (height - heightOf(layer)) / 2;
    for (const item of layer) {
      const width = item.width || wide;
      all.set(item.id, { left: left + (wide - width) / 2, top, width, height: item.height, column });
      top += item.height + gaps.y;
    }
    left = column.right + gaps.x;
  }
  const boxOf = (id: string) => all.get(id) as Box;
  return {
    boxes: new Map(items.map(({ id }) => [id, boxOf(id)])),
    routes: chains.map(({ link, chain }) => ({ link, boxes: chain.map(boxOf) })),
    starts: (rows[0] ?? []).map(({ id }) => boxOf(id)),
    width: Math.max(0, left - gaps.x),
    height,
  };
}

/** 算出每一项放在哪里、线怎么走。没有先后的几组从上到下排开，各占各的地方，线不会互相交叉。 */
export function layoutFlow(items: readonly FlowItem[], links: readonly FlowLink[], gaps: FlowGaps): FlowLayout {
  const groups = connectedGroups(items.map(({ id }) => id), links.map(({ from, to }) => ({ fromTaskId: from, toTaskId: to })));
  const all: FlowLayout = { boxes: new Map(), routes: [], starts: [], width: 0, height: 0 };
  for (const group of groups) {
    const inside = new Set(group);
    const part = layoutGroup(items.filter(({ id }) => inside.has(id)), links.filter(({ from }) => inside.has(from)), gaps);
    const top = all.height > 0 ? all.height + gaps.y : 0;
    const lower = (box: Box): Box => ({ ...box, top: box.top + top });
    for (const [id, box] of part.boxes) all.boxes.set(id, lower(box));
    all.routes.push(...part.routes.map(({ link, boxes }) => ({ link, boxes: boxes.map(lower) })));
    all.starts.push(...part.starts.map(lower));
    all.width = Math.max(all.width, part.width);
    all.height = top + part.height;
  }
  return all;
}

const middle = (box: Box) => box.top + box.height / 2;

/** 一条线的画法：只在两列之间的空隙里拐弯，经过列的时候走直线。 */
export function pathOf(boxes: readonly Box[]): string {
  return boxes
    .map((box, index) => {
      const y = middle(box);
      const last = boxes[index - 1];
      if (!last) return `M${box.left + box.width} ${y}H${box.column.right}`;
      const from = last.column.right;
      const bend = (from + box.column.left) / 2;
      const end = index === boxes.length - 1 ? box.left : box.column.right;
      return `C${bend} ${middle(last)} ${bend} ${y} ${box.column.left} ${y}H${end}`;
    })
    .join("");
}

/** 竖线两端圆角的半径 */
export const CORNER = 12;

/**
 * 从竖线接到第一列的每个任务，x 是竖线的位置（详情-18）。
 * 节点在左边时，竖线从第一个到最后一个，两端是圆角；节点在上面时，竖线从 above 往下，只有最后一个是圆角。
 */
export function belongPath(starts: readonly Box[], x: number, above?: number): string {
  const last = starts.at(-1);
  if (!last) return "";
  const across = (box: Box) => `M${x} ${middle(box)}H${box.left}`;
  const [first] = starts;
  if (above === undefined && (!first || first === last)) return across(last);
  const turn = `V${middle(last) - CORNER}Q${x} ${middle(last)} ${x + CORNER} ${middle(last)}H${last.left}`;
  if (above !== undefined || !first) return `M${x} ${above ?? 0}${turn}${starts.slice(0, -1).map(across).join("")}`;
  return `M${first.left} ${middle(first)}H${x + CORNER}Q${x} ${middle(first)} ${x} ${middle(first) + CORNER}${turn}${starts.slice(1, -1).map(across).join("")}`;
}

interface Spot {
  x: number;
  y: number;
}
/** 圆点先放在一段弯线的正中，太挤时往一边挪。 */
const SPOTS = [0.5, 0.3, 0.7];
/** 两个圆点至少隔这么远，才分得开、点得到 */
const APART = 20;

/** 每条有说明的线，圆点放在哪里：在中间那一段上，互相不盖住（详情-26）。 */
export function aboutSpots(routes: FlowLayout["routes"]): { link: FlowLink; about: string; spot: Spot }[] {
  const taken: Spot[] = [];
  return routes.flatMap(({ link, boxes }) => {
    const index = Math.floor((boxes.length - 1) / 2);
    const [from, to] = [boxes[index], boxes[index + 1]];
    if (!link.about || !from || !to) return [];
    const [start, end] = [{ x: from.column.right, y: middle(from) }, { x: to.column.left, y: middle(to) }];
    // 和 pathOf 里的弯线是同一条：两个控制点都在正中间。
    const at = (t: number): Spot => ({
      x: start.x + (end.x - start.x) * (1.5 * t * (1 - t) + t ** 3),
      y: start.y + (end.y - start.y) * (3 * t ** 2 - 2 * t ** 3),
    });
    const free = (spot: Spot) => taken.every(({ x, y }) => Math.hypot(x - spot.x, y - spot.y) >= APART);
    const spot = SPOTS.map(at).find(free) ?? at(0.5);
    taken.push(spot);
    return [{ link, about: link.about, spot }];
  });
}
