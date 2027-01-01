import type { Workspace } from "../model/workspace.ts";
import { type Place, placeOf } from "./place.ts";
import { softLinkProblem, type Target } from "./soft-links.ts";
import { joinProblem, linkProblem } from "./streams.ts";

/** 硬连接做的事，首都不动：排先后、把整条接到任务后面、把任务那一枝移过来、把整条并过来。 */
export type HardKind = "order" | "attach" | "take" | "merge";
export type LinkKind = HardKind | "soft";

/**
 * 连接矩阵，和 docs/01 第七节的表一一对应。键是“首 尾”，own 表示尾在首的任务流里，other 表示在别的任务流里。
 * 尾是任务时，不管在哪条里都是排先后；在别的任务流里时还会先移过来（连接-2）。不能连的不写。
 */
const MATRIX: Readonly<Record<string, HardKind>> = {
  "task own-task": "order",
  "task other-task": "order",
  "task other-stream": "attach",
  "stream other-task": "take",
  "stream other-stream": "merge",
};

export interface Connection {
  target: Target;
  /** 能做的，硬的在前，第一个是默认的（矩阵-2） */
  kinds: [LinkKind, ...LinkKind[]];
}

const sideOf = (from: Place, to: Place) => (from.stream?.id === to.stream?.id ? "own" : "other");

/** 从一个任务或任务流连到另一个，能做什么。什么都不能做时为 null。 */
export function connectionOf(ws: Workspace, from: Target, target: Target): Connection | null {
  const [a, b] = [placeOf(ws, from.type, from.id), placeOf(ws, target.type, target.id)];
  const hard = a && b && MATRIX[`${from.type} ${sideOf(a, b)}-${target.type}`];
  if (!hard) return null;
  const problem = hard === "order" ? linkProblem(ws, from.id, target.id) : joinProblem(ws, from, target);
  const soft = softLinkProblem(ws, from, target) === null;
  if (problem === null) return { target, kinds: soft ? [hard, "soft"] : [hard] };
  return soft ? { target, kinds: ["soft"] } : null;
}
