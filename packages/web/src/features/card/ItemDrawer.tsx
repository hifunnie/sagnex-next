import { type Place, type TaskPlace, type Workspace, type Ymd } from "@sagnex/domain";
import { useMemo } from "react";
import type { Target } from "@/data/route";
import { Drawer, type IconName } from "@/ui";
import { CardPanel } from "./CardPanel";
import type { OnConnect } from "./connect";
import { StreamMenu } from "./StreamMenu";
import { StreamPanel } from "./StreamPanel";
import { TaskMenu } from "./TaskMenu";
import { TaskPanel } from "./TaskPanel";

export interface ItemDrawerProps {
  workspace: Workspace;
  today: Ymd;
  target: Target;
  place: Place;
  edit: boolean;
  onNewTask: (place: TaskPlace) => void;
  onConnect: OnConnect;
  onClose: () => void;
}

const HEADS: Record<Target["type"], { name: string; icon: IconName }> = {
  card: { name: "卡片", icon: "card" },
  stream: { name: "任务流", icon: "flow" },
  task: { name: "任务", icon: "check" },
};

/** 右边的抽屉。卡片、任务流、任务共用一个样子，只是内容不同。 */
export function ItemDrawer({ workspace, today, target, place, edit, onNewTask, onConnect, onClose }: ItemDrawerProps) {
  const { card, stream, task, archived } = place;
  const { name, icon } = HEADS[target.type];
  const editName = useMemo(() => (edit ? { target } : null), [edit, target]);
  const common = { workspace, today, locked: archived, onConnect };
  const menu = () => {
    if (archived) return null;
    if (task) return <TaskMenu workspace={workspace} task={task} onRemoved={onClose} />;
    return stream && <StreamMenu workspace={workspace} stream={stream} onLeave={onClose} />;
  };
  return (
    <Drawer
      label={`${name}详情`}
      icon={icon}
      itemId={target.id}
      editName={editName}
      onClose={onClose}
      menu={menu()}
      head={name}
    >
      {task && <TaskPanel {...common} task={task} onNewTask={onNewTask} />}
      {!task && stream && <StreamPanel {...common} stream={stream} />}
      {!task && !stream && <CardPanel {...common} card={card} />}
    </Drawer>
  );
}
