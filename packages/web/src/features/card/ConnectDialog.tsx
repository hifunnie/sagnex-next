import { type AnyCommand, branchOf, type Connection, connectionOf, firstTasks, isBlankStream, type LinkKind, type Place, placeOf, softLinkBetween, type Stream, type Target, titleOf, type Workspace } from "@sagnex/domain";
import { useState } from "react";
import { perform } from "@/data/perform";
import { Hint, Segments, Stack, TextField } from "@/ui";
import { FormDialog } from "../shared/FormDialog";
import { lossText } from "../shared/removal";
import { MAX_ABOUT } from "./AboutDialog";

/** 要把哪两样连起来：from 是首，不动；to 是尾。only：从菜单和抽屉里来的，种类已经定了（详情-23）。 */
export interface Connecting {
  from: Target;
  to: Target;
  only?: "order" | "attach" | "soft";
}

const CHOICES: Record<LinkKind, string> = { order: "排先后", attach: "接到后面", take: "移过来", merge: "并过来", soft: "只是有关联" };
const EMPTIED = [
  { value: "keep", text: "留着" },
  { value: "delete", text: "一起删除" },
] as const;
type Emptied = (typeof EMPTIED)[number]["value"];

interface Ends {
  from: Place;
  to: Place;
}

const nameOf = (stream: Stream | null) => stream?.title ?? "未命名任务流";
const isSame = ({ from, to }: Ends) => from.stream?.id === to.stream?.id;

/** 要移过来的那一枝。尾不是任务，或者本来就在同一条里时没有。 */
function movedBranch(workspace: Workspace, kind: LinkKind, ends: Ends) {
  const { task, stream } = ends.to;
  return kind !== "soft" && task && stream && !isSame(ends) ? { stream, ...branchOf(workspace, task.id) } : null;
}

/** 整条接过来或并过来会怎样。 */
function wholeText(workspace: Workspace, { from, to }: Ends): string {
  const count = workspace.tasks.filter((task) => task.streamId === to.stream?.id).length;
  const where = from.task ? `接在“${from.task.title}”后面` : "直接挂在它下面";
  const moved = count > 0 ? `“${nameOf(to.stream)}”的 ${count} 个任务移到“${nameOf(from.stream)}”，${where}` : `“${nameOf(to.stream)}”里没有任务`;
  const written = to.stream && !isBlankStream(workspace, to.stream.id) ? `，写过的内容转给“${titleOf(from)}”` : "";
  return `${moved}。“${nameOf(to.stream)}”的节点消失${written}`;
}

/** 这样连会怎样（详情-24）。 */
function resultOf(workspace: Workspace, kind: LinkKind, ends: Ends): string {
  const { from, to } = ends;
  if (kind === "soft") return from.stream && to.stream && !isSame(ends) ? "两条任务流都不变" : "只表示有关，别的都不变";
  if (kind === "attach" || kind === "merge") return wholeText(workspace, ends);
  const branch = movedBranch(workspace, kind, ends);
  if (!branch) return `先做“${titleOf(from)}”，再做“${titleOf(to)}”`;
  const who = branch.ids.size > 1 ? `和它后面的，一共 ${branch.ids.size} 个任务` : "";
  return `“${titleOf(to)}”${who}移到“${nameOf(from.stream)}”，${from.task ? `接在“${from.task.title}”后面` : "直接挂在它下面"}`;
}

/** 移过来时会断开哪些先后，逐条写明（详情-24）。 */
function cutText(workspace: Workspace, cut: readonly { fromTaskId: string; toTaskId: string }[]): string {
  const names = new Map(workspace.tasks.map((task) => [task.id, task.title]));
  return `会断开：${cut.map(({ fromTaskId, toTaskId }) => `${names.get(fromTaskId)} → ${names.get(toTaskId)}`).join("；")}`;
}

/** 有没有新的先后线可以写说明。整条接过来、里面却没有任务时没有。 */
const isWritable = (workspace: Workspace, kind: LinkKind, { to }: Ends) =>
  kind === "order" || kind === "soft" || (kind === "attach" && firstTasks(workspace, to.stream?.id ?? "").length > 0);

interface Answer {
  kind: LinkKind;
  about: string;
  emptied: Emptied;
}

/** 要执行的操作，和做完后的提示（详情-12）。 */
function commandFor({ from, to }: Connecting, ends: Ends, { kind, about, emptied }: Answer): { command: AnyCommand; text: string } {
  const description = about.trim() || null;
  const into = nameOf(ends.from.stream);
  switch (kind) {
    case "order":
      return { command: { name: "link-tasks", input: { fromTaskId: from.id, toTaskId: to.id, description, emptied } }, text: isSame(ends) ? "已连接" : `已连接，“${titleOf(ends.to)}”移到“${into}”` };
    case "attach":
      return { command: { name: "attach-stream", input: { taskId: from.id, streamId: to.id, description } }, text: `“${nameOf(ends.to.stream)}”已接到“${titleOf(ends.from)}”后面` };
    case "take":
      return { command: { name: "move-task", input: { id: to.id, streamId: from.id, emptied } }, text: `“${titleOf(ends.to)}”已移到“${into}”` };
    case "merge":
      return { command: { name: "merge-streams", input: { id: to.id, intoId: from.id } }, text: `“${nameOf(ends.to.stream)}”已并入“${into}”` };
    default:
      return {
        command: { name: "add-soft-link", input: { id: crypto.randomUUID(), fromType: from.type, fromId: from.id, toType: to.type, toId: to.id, description } },
        text: `已关联“${titleOf(ends.to)}”`,
      };
  }
}

function EmptiedField({ workspace, stream, value, onChange }: { workspace: Workspace; stream: Stream; value: Emptied; onChange: (value: Emptied) => void }) {
  const label = `原来的“${nameOf(stream)}”空了，怎么办？`;
  const loss = lossText(workspace, "stream", stream.id);
  return (
    <Stack label={label}>
      <Segments wide label={label} value={value} options={EMPTIED} onChange={onChange} />
      {value === "delete" && <Hint>{loss ? `会一起删掉 ${loss}` : "里面没有备注和关联"}</Hint>}
    </Stack>
  );
}

/** 打开时就定下能选什么，别处改了数据也不会在手底下变。真的不能连了，提交时会说明。 */
function connectionFor(workspace: Workspace, { from, to, only }: Connecting): Connection | null {
  return only ? { target: to, kinds: [only] } : connectionOf(workspace, from, to);
}

/** 连接弹窗：选怎么连，写说明，看清结果再确定（详情-22 到 详情-28）。 */
export function ConnectDialog({ workspace, connecting, onClose }: { workspace: Workspace; connecting: Connecting; onClose: () => void }) {
  const { from, to } = connecting;
  const [connection] = useState(() => connectionFor(workspace, connecting));
  const [answer, setAnswer] = useState<Answer>(() => ({
    kind: connection?.kinds[0] ?? "soft",
    // 原来有软关联的，说明先填好，改成先后时不会丢（连接-5）。
    about: softLinkBetween(workspace, from, to)?.description ?? "",
    emptied: "keep",
  }));
  const ends = { from: placeOf(workspace, from.type, from.id), to: placeOf(workspace, to.type, to.id) };
  if (!connection || !ends.from || !ends.to) return null;
  const both: Ends = { from: ends.from, to: ends.to };
  const { kind, about, emptied } = answer;
  const change = (part: Partial<Answer>) => setAnswer({ ...answer, ...part });
  const writable = isWritable(workspace, kind, both);
  const branch = movedBranch(workspace, kind, both);
  // 移走后会空、又写过内容的，要问怎么办（详情-28）。
  const empty = branch?.empties && !isBlankStream(workspace, branch.stream.id) ? branch.stream : null;
  const submit = () => {
    const { command, text } = commandFor(connecting, both, answer);
    return perform(command, text, onClose);
  };
  return (
    <FormDialog
      title={`${titleOf(both.from)} ${connecting.only === "soft" ? "和" : "→"} ${titleOf(both.to)}`}
      action="确定"
      {...(!writable && { focusAction: `${kind} ${emptied}` })}
      onSubmit={submit}
      onClose={onClose}
    >
      {(onEnter) => (
        <>
          {connection.kinds.length > 1 && (
            <Segments wide label="怎么连" value={kind} options={connection.kinds.map((value) => ({ value, text: CHOICES[value] }))} onChange={(next) => change({ kind: next })} />
          )}
          <p>{resultOf(workspace, kind, both)}</p>
          {branch && branch.cut.length > 0 && <p>{cutText(workspace, branch.cut)}</p>}
          {writable && <TextField key={kind} focused label="说明，可以不写" value={about} onChange={(text) => change({ about: text })} maxLength={MAX_ABOUT} onEnter={onEnter} />}
          {empty && <EmptiedField workspace={workspace} stream={empty} value={emptied} onChange={(next) => change({ emptied: next })} />}
        </>
      )}
    </FormDialog>
  );
}
