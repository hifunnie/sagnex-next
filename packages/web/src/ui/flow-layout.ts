export interface FlowItem {
  id: string;
  width: number;
  height: number;
}

export interface FlowLink {
  from: string;
  to: string;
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

/** 每一项在第几列：前面的一定在左边。没有前一步的，紧挨着它的后一步放。 */
function columnsOf(items: readonly FlowItem[], links: readonly FlowLink[]): Map<string, number> {
  const columns = new Map(items.map(({ id }) => [id, 0]));
  const at = (id: string) => columns.get(id) ?? 0;
  for (let round = 0; round < items.length; round += 1) {
    const late = links.filter(({ from, to }) => at(to) <= at(from));
    if (late.length === 0) break;
    for (const { from, to } of late) columns.set(to, Math.max(at(to), at(from) + 1));
  }
  for (const { id } of items) {
    if (links.some((link) => link.to === id)) continue;
    const after = links.filter((link) => link.from === id).map((link) => at(link.to));
    if (after.length > 0) columns.set(id, Math.min(...after) - 1);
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

/** 算出每一项放在哪里、线怎么走。整体从左到右，每一列上下居中。 */
export function layoutFlow(items: readonly FlowItem[], links: readonly FlowLink[], gaps: FlowGaps): FlowLayout {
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
    width: Math.max(0, left - gaps.x),
    height,
  };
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
