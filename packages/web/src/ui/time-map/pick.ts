import type { Point } from "../pack";
import { type Camera, toScreen } from "./camera";
import type { TimeLayout } from "./layout";
import { isInside, type LinkLine } from "./link-lines";
import type { Motion } from "./motion";

/** 鼠标指着什么 */
export interface Focus {
  type: "task" | "card" | "link";
  id: string;
}

interface Seen {
  layout: TimeLayout;
  lines: readonly LinkLine[];
  linked: ReadonlySet<string>;
  /** 每个胶囊有多宽，圆点是 0 */
  widths: ReadonlyMap<string, number>;
}

const TASK_REACH = 20;
/** 胶囊两头是圆的，少算一点 */
const ROUND_END = 14;
const LINE_REACH = 7;

/** 离这一点最近的任务。展开的胶囊整条都能点。 */
function taskAt(at: Point, { layout, widths }: Seen, motion: Motion, camera: Camera): string | null {
  let best: string | null = null;
  let shortest = TASK_REACH;
  for (const node of layout.nodes.values()) {
    const now = motion.nodes.get(node.id);
    if (!now || now.shown < 0.02) continue;
    const spot = toScreen(camera, node);
    const half = Math.max(0, (widths.get(node.id) ?? 0) / 2 - ROUND_END);
    const away = Math.hypot(Math.max(0, Math.abs(spot.x - at.x) - half), spot.y - at.y);
    if (away < shortest) [best, shortest] = [node.id, away];
  }
  return best;
}

/** 一点到一小段线有多远 */
function awayFrom({ x, y }: Point, a: Point, b: Point): number {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const part = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - a.x - dx * part, y - a.y - dy * part);
}

/** 先看任务，再看软关联的线，最后看卡片。 */
export function pickAt(at: Point, seen: Seen, motion: Motion, camera: Camera): Focus | null {
  const { layout, lines, linked } = seen;
  const task = taskAt(at, seen, motion, camera);
  if (task) return { type: "task", id: task };
  const spot = { x: (at.x - camera.x) / camera.zoom, y: (at.y - camera.y) / camera.zoom };
  const reach = LINE_REACH / camera.zoom;
  const card = layout.plots.find((plot) => isInside(spot, plot.edge));
  const line = lines.find(
    ({ link, points }) =>
      linked.has(link.id) &&
      // 从别的卡片下面穿过的那一段看不见，不算。
      (!card || link.ends.some((end) => end.cardId === card.id)) &&
      points.some((point, index) => index > 0 && awayFrom(spot, points[index - 1] as Point, point) < reach),
  );
  if (line) return { type: "link", id: line.link.id };
  return card ? { type: "card", id: card.id } : null;
}
