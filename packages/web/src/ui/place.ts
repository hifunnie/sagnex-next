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
