import type { Ymd } from "@sagnex/domain";
import type { ReactNode } from "react";
import type { WorkStatus } from "@/design";
import { Card, CardHead, Progress } from "./Card";
import styles from "./FocusCard.module.css";
import { ListPopover } from "./List";
import { PriorityChip, StatusMark, type TagInfo, TagRow } from "./Marks";
import { Stepper } from "./Stepper";
import { FocalTask, type FocalTaskInfo, MiniTask, type TaskBrief } from "./Task";

interface At {
  index: number;
  count: number;
  onChange: (index: number) => void;
}

export interface FocusCardProps {
  title: string;
  status: WorkStatus;
  done: number;
  total: number;
  highPriority: boolean;
  tags: readonly TagInfo[];
  /** 没起名的任务流，title 为 null */
  stream: { title: string | null; status: WorkStatus };
  streamAt: At;
  taskAt: At;
  task: FocalTaskInfo;
  before: readonly TaskBrief[];
  after: readonly TaskBrief[];
  today: Ymd;
  notes: ReactNode;
  onOpenCard: () => void;
  onOpenTask: () => void;
  /** 点了前后的某个任务 */
  onNeighbor: (id: string) => void;
}

const SHOWN = 2;
/** 连线在图里的位置：图高 142，小方块 30，间隔 12。 */
const MIDDLE = 71;
const WIRE = { width: 28, neighbor: 21, focal: 10 };

/** 一侧的连线。side 是小方块在哪一边。 */
function Wires({ tasks, side }: { tasks: readonly TaskBrief[]; side: "before" | "after" }) {
  const spread = tasks.length > 1 ? [-1, 1] : [0];
  return (
    <svg className={styles.wires} viewBox={`0 0 ${WIRE.width} ${MIDDLE * 2}`} aria-hidden="true">
      {tasks.map((task, index) => {
        const far = MIDDLE + (spread[index] ?? 0) * WIRE.neighbor;
        const near = MIDDLE + (spread[index] ?? 0) * WIRE.focal;
        const [from, to] = side === "before" ? [far, near] : [near, far];
        const half = WIRE.width / 2;
        return (
          <g key={task.id} data-status={task.status}>
            <path d={`M0 ${from}C${half} ${from} ${half} ${to} ${WIRE.width} ${to}`} />
            <circle cx={WIRE.width} cy={to} r="3" />
          </g>
        );
      })}
    </svg>
  );
}

function Neighbors({ tasks, side, onChoose }: { tasks: readonly TaskBrief[]; side: "before" | "after"; onChoose: (id: string) => void }) {
  const rest = tasks.slice(SHOWN);
  const name = side === "before" ? "其他前一步" : "其他后一步";
  return (
    <div className={styles.neighbors} data-side={side}>
      {tasks.slice(0, SHOWN).map((task) => (
        <MiniTask key={task.id} task={task} onChoose={() => onChoose(task.id)} />
      ))}
      {rest.length > 0 && (
        <div className={styles.rest}>
          <ListPopover
            title={name}
            side={side === "before" ? "start" : "end"}
            groups={[
              {
                items: rest.map(({ id, title, status }) => ({
                  id,
                  text: title,
                  lead: <StatusMark status={status} />,
                  onChoose: () => onChoose(id),
                })),
              },
            ]}
            trigger={(props) => (
              <button {...props} type="button" className={styles.more} aria-label={`${name} ${rest.length} 个`}>
                +{rest.length}
              </button>
            )}
          />
        </div>
      )}
    </div>
  );
}

/** 聚焦页的卡片。所有卡片一样高，切换时高度不变。 */
export function FocusCard(props: FocusCardProps) {
  const { title, status, done, total, highPriority, tags, stream, streamAt, taskAt, task, before, after, today, notes } = props;
  return (
    <Card status={status}>
      <div className={styles.top}>
        <CardHead title={title} onOpen={props.onOpenCard}>
          <Progress done={done} total={total} />
        </CardHead>
        <TagRow tags={tags}>{highPriority && <PriorityChip priority="high" />}</TagRow>
        <div className={styles.stream}>
          <StatusMark status={stream.status} />
          <span className={styles.streamName}>{stream.title ?? "未命名任务流"}</span>
          <Stepper label="任务流" icon="flow" {...streamAt} />
          <Stepper label="任务" icon="card" {...taskAt} />
        </div>
      </div>
      <div className={styles.stage}>
        <Neighbors tasks={before} side="before" onChoose={props.onNeighbor} />
        <Wires tasks={before.slice(0, SHOWN)} side="before" />
        <FocalTask task={task} today={today} notes={notes} onOpen={props.onOpenTask} />
        <Wires tasks={after.slice(0, SHOWN)} side="after" />
        <Neighbors tasks={after} side="after" onChoose={props.onNeighbor} />
      </div>
    </Card>
  );
}
