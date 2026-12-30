import { type Place, type TaskPlace, type Workspace, type Ymd } from "@sagnex/domain";
import { useMemo } from "react";
import { openCard, type Target } from "@/data/route";
import { Button, Drawer, type IconName } from "@/ui";
import { CardPanel } from "./CardPanel";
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
  onClose: () => void;
}

const HEADS: Record<Target["type"], { name: string; icon: IconName }> = {
  card: { name: "卡片", icon: "card" },
  stream: { name: "任务流", icon: "flow" },
  task: { name: "任务", icon: "check" },
};

/** 右边的抽屉。卡片、任务流、任务共用一个样子，只是内容不同。 */
export function ItemDrawer({ workspace, today, target, place, edit, onNewTask, onClose }: ItemDrawerProps) {
  const { card, stream, task, archived } = place;
  const { name, icon } = HEADS[target.type];
  const editName = useMemo(() => (edit ? { target } : null), [edit, target]);
  const common = { workspace, today, locked: archived };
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
      head={
        <>
          {name}
          {task && stream && (
            <Button small kind="quiet" onClick={() => openCard(card.id, { type: "stream", id: stream.id })}>
              {stream.title ?? "未命名任务流"}
            </Button>
          )}
        </>
      }
    >
      {task && <TaskPanel {...common} task={task} onNewTask={onNewTask} />}
      {!task && stream && <StreamPanel {...common} stream={stream} />}
      {!task && !stream && <CardPanel {...common} card={card} />}
    </Drawer>
  );
}
