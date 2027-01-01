import type { Workspace } from "../model/workspace.ts";
import { type Place, placeOf } from "./place.ts";
import { softLinkProblem, type Target } from "./soft-links.ts";
import { linkProblem, mergeProblem, moveProblem } from "./streams.ts";

/** 硬连接做的事：排先后、把起点移到那一条、把对方移过来、并入那一条。 */
export type HardKind = "order" | "move" | "take" | "merge";
export type LinkKind = HardKind | "soft";
interface Cell {
  hard: HardKind;
  prefer: "hard" | "soft";
}

/**
 * 连接矩阵，和 docs/01 第七节的表一一对应。键是“起点 终点”，own 表示终点在起点的任务流里，other 表示在别的任务流里。
 * 同组和同任务流的任务做的事一样，所以合成一格；表里打 ✗ 的不写。
 */
const MATRIX: Readonly<Record<string, Cell>> = {
  "task own-task": { hard: "order", prefer: "hard" },
  "task other-task": { hard: "order", prefer: "soft" },
  "task other-stream": { hard: "move", prefer: "hard" },
  "stream other-task": { hard: "take", prefer: "soft" },
  "stream other-stream": { hard: "merge", prefer: "soft" },
};

const PROBLEMS: Record<HardKind, (ws: Workspace, from: string, to: string) => string | null> = {
  order: linkProblem,
  move: moveProblem,
  take: (ws, from, to) => moveProblem(ws, to, from),
  merge: mergeProblem,
};

export interface Connection {
  target: Target;
  /** 能做的，硬的在前 */
  kinds: LinkKind[];
  /** 默认选中的。默认的那种不能选时是另一种（矩阵-2） */
  prefer: LinkKind;
}

const sideOf = (from: Place, to: Place) => (from.stream?.id === to.stream?.id ? "own" : "other");

/** 从一个任务或任务流连到另一个，能做什么、默认做什么。什么都不能做时为 null。 */
export function connectionOf(ws: Workspace, from: Target, target: Target): Connection | null {
  const [a, b] = [placeOf(ws, from.type, from.id), placeOf(ws, target.type, target.id)];
  const cell = a && b && MATRIX[`${from.type} ${sideOf(a, b)}-${target.type}`];
  if (!cell) return null;
  const kinds: LinkKind[] = [];
  if (PROBLEMS[cell.hard](ws, from.id, target.id) === null) kinds.push(cell.hard);
  if (softLinkProblem(ws, from, target) === null) kinds.push("soft");
  const wanted = cell.prefer === "hard" ? cell.hard : "soft";
  const prefer = kinds.includes(wanted) ? wanted : kinds[0];
  return prefer ? { target, kinds, prefer } : null;
}
