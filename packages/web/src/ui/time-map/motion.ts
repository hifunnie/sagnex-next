import type { PastStatus } from "@sagnex/domain";
import type { MapWire } from "./layout";

/*
 * 动画只管“怎么变过去”，不管现在是哪一刻。
 * 要变成什么样由 MotionGoal 给出，每一帧往那边走一点。
 */

/** 一个任务现在画成什么样。除了 size，都是 0 到 1。 */
export interface NodeMotion {
  status: PastStatus;
  /** 圆点展开成胶囊的程度，会稍微弹过头 */
  open: number;
  openSpeed: number;
  /** 整体大小，墨色到达时轻轻弹一下 */
  size: number;
  sizeSpeed: number;
  glow: number;
  paused: number;
  done: number;
  shown: number;
  /** 做完以后过了几秒，用来画波纹。没有波纹时为 null */
  sinceDone: number | null;
}

export interface MotionGoal {
  status: ReadonlyMap<string, PastStatus>;
  /** 任务有多清楚，0 是看不见 */
  shownOf: (id: string, status: PastStatus) => number;
  wires: readonly MapWire[];
  /** 播放速度。快放时墨色也流得快一些 */
  speed: number;
}

export interface Motion {
  nodes: Map<string, NodeMotion>;
  /** 每条线上墨色流到了哪里，次序和 wires 相同 */
  ink: number[];
}

/** 动-3：每圈波纹 0.55 秒，第二圈晚一点开始 */
export const RIPPLE_SECONDS = 0.55;
export const SECOND_RIPPLE = 0.28;
/** 动-4：墨色流到下一步要多久 */
const INK_SECONDS = 0.65;
const INK_BACK_SECONDS = 0.25;
const ARRIVE_KICK = 5.2;
const EASE_SPEED = 6;
/** 弹簧的硬度和阻力：展开时弹一点，收回时干脆 */
const OPENING = { pull: 150, drag: 14 };
const CLOSING = { pull: 210, drag: 26 };
const SETTLING = { pull: 260, drag: 13 };
const STILL = 0.002;

export const createMotion = (): Motion => ({ nodes: new Map(), ink: [] });

const isOpen = (status: PastStatus) => (status === "in_progress" ? 1 : 0);
const flows = ({ from, to }: MapWire, status: MotionGoal["status"]) => status.get(from) === "done" && Boolean(status.get(to));

/** 动-7：直接变成当时的样子，不弹，也没有波纹。 */
export function jumpTo(motion: Motion, goal: MotionGoal): void {
  motion.nodes = new Map(
    [...goal.status].map(([id, status]) => {
      const open = isOpen(status);
      const still = { openSpeed: 0, size: 1, sizeSpeed: 0, sinceDone: null };
      return [id, { ...still, status, open, glow: open, paused: Number(status === "paused"), done: Number(status === "done"), shown: goal.shownOf(id, status) }];
    }),
  );
  motion.ink = goal.wires.map((wire) => Number(flows(wire, goal.status)));
}

/** 刚做完时开始计时，波纹放完或又不是已完成时停下。 */
function rippleAfter({ status: before, sinceDone }: NodeMotion, status: PastStatus, seconds: number): number | null {
  if (status !== "done") return null;
  if (before && before !== "done") return 0;
  if (sinceDone === null) return null;
  const next = sinceDone + seconds;
  return next > RIPPLE_SECONDS * (1 + SECOND_RIPPLE) ? null : next;
}

function moveSprings(node: NodeMotion, open: number, seconds: number): boolean {
  const { pull, drag } = open ? OPENING : CLOSING;
  // 分成两小步算，掉帧时弹簧也不会失控。
  for (let half = 0; half < 2; half += 1) {
    const step = seconds / 2;
    node.openSpeed += ((open - node.open) * pull - node.openSpeed * drag) * step;
    node.open += node.openSpeed * step;
    node.sizeSpeed += ((1 - node.size) * SETTLING.pull - node.sizeSpeed * SETTLING.drag) * step;
    node.size += node.sizeSpeed * step;
  }
  return Math.abs(node.openSpeed) + Math.abs(node.sizeSpeed) + Math.abs(open - node.open) > STILL;
}

function moveNode(node: NodeMotion, status: PastStatus, shown: number, seconds: number): boolean {
  node.sinceDone = rippleAfter(node, status, seconds);
  node.status = status;
  const open = isOpen(status);
  let moving = moveSprings(node, open, seconds) || node.sinceDone !== null;
  const part = 1 - Math.exp(-seconds * EASE_SPEED);
  const goals = { glow: open, paused: Number(status === "paused"), done: Number(status === "done"), shown };
  for (const key of ["glow", "paused", "done", "shown"] as const) {
    node[key] += (goals[key] - node[key]) * part;
    if (Math.abs(goals[key] - node[key]) > STILL) moving = true;
  }
  return moving;
}

/** 往目标走一点。返回还有没有东西在动。 */
export function moveOn(motion: Motion, goal: MotionGoal, seconds: number): boolean {
  let moving = false;
  goal.wires.forEach((wire, index) => {
    const before = motion.ink[index] ?? 0;
    const forward = flows(wire, goal.status);
    const step = forward ? (seconds / INK_SECONDS) * Math.max(1, goal.speed) : -seconds / INK_BACK_SECONDS;
    const ink = Math.max(0, Math.min(1, before + step));
    motion.ink[index] = ink;
    if (ink !== before) moving = true;
    const next = motion.nodes.get(wire.to);
    if (next && before < 1 && ink === 1 && goal.status.get(wire.to) !== "done") next.sizeSpeed += ARRIVE_KICK;
  });
  for (const [id, node] of motion.nodes) {
    const status = goal.status.get(id) ?? null;
    if (moveNode(node, status, goal.shownOf(id, status), seconds)) moving = true;
  }
  return moving;
}
