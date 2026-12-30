import { type Card, pausedTogether, removalProblem, runningTasks, type Workspace } from "@sagnex/domain";
import { useState } from "react";
import { perform } from "@/data/perform";
import { openCard } from "@/data/route";
import { type ListGroup, type ListItem, Menu } from "@/ui";
import { CreateTaskDialog } from "./CreateTaskDialog";
import { PauseCardDialog } from "./PauseCardDialog";
import { needsWarning, type Removal, remove, RemoveDialog } from "./removal";
import { CreateTagDialog, tagPage } from "./tag-list";

export interface CardMenuProps {
  workspace: Workspace;
  card: Card;
  /** 在详情里：外面已有“新建任务”，名称、说明和标签用名称旁的笔改，不再重复 */
  inside?: boolean;
  /** 删除之后去哪里 */
  onRemoved: () => void;
}

/** 整卡暂停，或者把上次一起暂停的恢复（卡片-6、卡片-7）。 */
function pauseItems(workspace: Workspace, id: string, onPause: () => void): ListItem[] {
  const running = runningTasks(workspace, id).length;
  const paused = pausedTogether(workspace, id)?.taskIds.length ?? 0;
  const resume = () => void perform({ name: "resume-card", input: { id } }, `已恢复 ${paused} 个任务`);
  return [
    {
      id: "pause",
      text: "整卡暂停",
      icon: "pause",
      onChoose: onPause,
      ...(running > 0 ? { hint: `${running} 个` } : { unavailable: "没有正在进行的任务" }),
    },
    ...(paused > 0 ? [{ id: "resume", text: "一起恢复", icon: "undo" as const, hint: `${paused} 个`, onChoose: resume }] : []),
  ];
}

/** 一张卡片能做的事（全部-11）。已归档的只能恢复（归档-4）。 */
export function CardMenu(props: CardMenuProps) {
  const { id, archivedAt } = props.card;
  if (archivedAt === null) return <OpenCardMenu {...props} />;
  const restore = () => void perform({ name: "set-archived", input: { type: "card", id, archived: false } }, "卡片已恢复");
  return <Menu label="更多操作" title="卡片操作" groups={[{ items: [{ id: "restore", text: "恢复这张卡片", icon: "undo", onChoose: restore }] }]} />;
}

function OpenCardMenu({ workspace, card, inside = false, onRemoved }: CardMenuProps) {
  const [dialog, setDialog] = useState<"task" | "tag" | "pause" | "remove" | null>(null);
  const { id, title } = card;
  const close = () => setDialog(null);
  const removal: Removal = { type: "card", id, title };
  const problem = removalProblem(workspace, "card", id);
  const archive = () => void perform({ name: "set-archived", input: { type: "card", id, archived: true } }, "卡片已归档");
  const outside: ListItem[] = [
    { id: "task", text: "添加任务", icon: "plus", onChoose: () => setDialog("task") },
    { id: "edit", text: "修改名称和说明", icon: "edit", onChoose: () => openCard(id, { type: "card", id }, true) },
    { id: "tags", text: "编辑标签", icon: "tag", next: () => tagPage(workspace, id, () => setDialog("tag")) },
  ];
  const groups: ListGroup[] = [
    {
      items: [
        ...(inside ? [] : outside),
        ...pauseItems(workspace, id, () => setDialog("pause")),
      ],
    },
    {
      items: [
        { id: "archive", text: "归档", icon: "archive", onChoose: archive },
        {
          id: "remove",
          text: "删除",
          icon: "trash",
          danger: true,
          ...(problem && { unavailable: "有任务时只能归档" }),
          onChoose: () => (needsWarning(workspace, "card", id) ? setDialog("remove") : void remove(removal, onRemoved)),
        },
      ],
    },
  ];
  return (
    <>
      <Menu label="更多操作" title="卡片操作" groups={groups} />
      {dialog === "task" && <CreateTaskDialog workspace={workspace} cardId={id} onClose={close} />}
      {dialog === "tag" && <CreateTagDialog workspace={workspace} cardId={id} onClose={close} />}
      {dialog === "pause" && <PauseCardDialog workspace={workspace} card={card} onClose={close} />}
      {dialog === "remove" && <RemoveDialog workspace={workspace} removal={removal} onDone={onRemoved} onClose={close} />}
    </>
  );
}
