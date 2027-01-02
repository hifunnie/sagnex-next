interface Size {
  width: number;
  height: number;
}

export interface Box extends Size {
  left: number;
  top: number;
}

/** 浮层和按钮怎么对齐：左边对齐、右边对齐、居中，或放在按钮右侧。 */
export type Side = "start" | "end" | "center" | "right";

const GAP = 6;
const EDGE = 8;
const LEAST = 120;

const within = (value: number, size: number, view: number) => Math.max(EDGE, Math.min(value, view - size - EDGE));

/** 右侧放不下就放左侧，两边都放不下时退回到下方。 */
function beside(anchor: Box, panel: Size, view: Size): { left: number; top: number } | null {
  const right = anchor.left + anchor.width + GAP;
  const left = anchor.left - GAP - panel.width;
  const top = within(anchor.top, panel.height, view.height);
  if (right + panel.width + EDGE <= view.width) return { left: right, top };
  return left >= EDGE ? { left: within(left, panel.width, view.width), top } : null;
}

/** 件-11：优先放在按钮下方，放不下就换到上方，任何时候都不超出窗口。 */
export function place(anchor: Box, panel: Size, view: Size, side: Side = "start"): { left: number; top: number } {
  if (side === "right") {
    const spot = beside(anchor, panel, view);
    if (spot) return spot;
  }
  const below = anchor.top + anchor.height + GAP;
  const above = anchor.top - GAP - panel.height;
  const fitsBelow = below + panel.height + EDGE <= view.height;
  const top = within(!fitsBelow && above >= EDGE ? above : below, panel.height, view.height);
  const shift = { start: 0, right: 0, center: (anchor.width - panel.width) / 2, end: anchor.width - panel.width }[side];
  return { left: within(anchor.left + shift, panel.width, view.width), top };
}

/** 放在一整块东西的哪一边（聚焦-16） */
export type Edge = "right" | "below" | "left" | "above";

/** 这一边最多能放多大。上下放时可以和它错开，所以宽度按整个窗口算，左右放时高度也是。 */
function roomAt(edge: Edge, block: Box, view: Size): Size {
  const [width, height] = [view.width - 2 * EDGE, view.height - 2 * EDGE];
  const before = (start: number) => start - GAP - EDGE;
  if (edge === "right") return { width: before(view.width - block.left - block.width), height };
  if (edge === "left") return { width: before(block.left), height };
  return { width, height: before(edge === "below" ? view.height - block.top - block.height : block.top) };
}

/** 选第一个放得下的；都放不下时，选上下较空的一边。 */
export function edgeFor(block: Box, panel: Size, view: Size): Edge {
  const fits = (edge: Edge) => {
    const room = roomAt(edge, block, view);
    return panel.width <= room.width && panel.height <= room.height;
  };
  const roomier = roomAt("above", block, view).height > roomAt("below", block, view).height ? "above" : "below";
  return (["right", "below", "left", "above"] as const).find(fits) ?? roomier;
}

/** 在这一边最多多高，留一点才点得到。 */
export const mostAt = (edge: Edge, block: Box, view: Size): number => Math.max(LEAST, roomAt(edge, block, view).height);

export function placeAt(edge: Edge, block: Box, panel: Size, view: Size): { left: number; top: number } {
  const spot = {
    right: { left: block.left + block.width + GAP, top: block.top },
    left: { left: block.left - GAP - panel.width, top: block.top },
    below: { left: block.left + block.width - panel.width, top: block.top + block.height + GAP },
    above: { left: block.left + block.width - panel.width, top: block.top - GAP - panel.height },
  }[edge];
  return { left: within(spot.left, panel.width, view.width), top: within(spot.top, panel.height, view.height) };
}

const covered = (a: Box, b: Box) =>
  Math.max(0, Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left)) *
  Math.max(0, Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top));

/** 放在旁边，右、左、下、上里选挡住 keep 最少的一处；一样时按这个顺序。 */
export function placeClear(anchor: Box, panel: Size, view: Size, keep: readonly Box[]): { left: number; top: number } {
  const { left, top, width, height } = anchor;
  const spots = [
    { left: left + width + GAP, top },
    { left: left - GAP - panel.width, top },
    { left, top: top + height + GAP },
    { left, top: top - GAP - panel.height },
  ].map((spot) => ({ left: within(spot.left, panel.width, view.width), top: within(spot.top, panel.height, view.height) }));
  // 挪回窗口里以后，可能反而盖住了自己。
  const cost = (spot: { left: number; top: number }) => [anchor, ...keep].reduce((sum, box) => sum + covered({ ...spot, ...panel }, box), 0);
  return spots.reduce((best, spot) => (cost(spot) < cost(best) ? spot : best));
}
