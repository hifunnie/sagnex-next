import { joinableStreams, removalProblem, type Stream, type Workspace } from "@sagnex/domain";
import { useState } from "react";
import { perform } from "@/data/perform";
import { pickInCard } from "@/data/route";
import { Menu } from "@/ui";
import { needsWarning, type Removal, remove, RemoveDialog } from "../shared/removal";
import { mergePage } from "./connect";

/** 任务流的“···”：改名、并入另一条、归档、删除（详情-20）。 */
export function StreamMenu({ workspace, stream, onLeave }: { workspace: Workspace; stream: Stream; onLeave: () => void }) {
  const [asking, setAsking] = useState(false);
  const { id, cardId, title } = stream;
  const removal: Removal = { type: "stream", id, title: title ?? "未命名任务流" };
  const problem = removalProblem(workspace, "stream", id);
  const archive = () => void perform({ name: "set-archived", input: { type: "stream", id, archived: true } }, "任务流已归档", onLeave);
  return (
    <>
      <Menu
        label="任务流操作"
        groups={[
          {
            items: [
              { id: "edit", text: "修改名称和说明", icon: "edit", onChoose: () => pickInCard(cardId, { type: "stream", id }, true) },
              {
                id: "merge",
                text: "并入另一条",
                icon: "merge",
                ...(joinableStreams(workspace, { type: "stream", id }).length === 0 ? { unavailable: "没有别的任务流" } : { next: () => mergePage(workspace, stream, onLeave) }),
              },
              { id: "archive", text: "归档", icon: "archive", onChoose: archive },
            ],
          },
          {
            items: [
              {
                id: "remove",
                text: "删除",
                icon: "trash",
                danger: true,
                ...(problem && { unavailable: "有任务时只能归档" }),
                onChoose: () => (needsWarning(workspace, "stream", id) ? setAsking(true) : void remove(removal, onLeave)),
              },
            ],
          },
        ]}
      />
      {asking && <RemoveDialog workspace={workspace} removal={removal} onDone={onLeave} onClose={() => setAsking(false)} />}
    </>
  );
}
