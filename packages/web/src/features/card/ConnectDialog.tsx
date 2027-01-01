import { type AnyCommand, type Connection, connectionOf, groupOf, isBlankStream, type LinkKind, type Place, placeOf, softLinkBetween, type Target, titleOf, type Workspace } from "@sagnex/domain";
import { useState } from "react";
import { perform } from "@/data/perform";
import { Hint, Segments, Stack, TextField } from "@/ui";
import { FormDialog } from "../shared/FormDialog";
import { lossText } from "../shared/removal";
import { MAX_ABOUT } from "./AboutDialog";

/** 要把哪两样连起来。only：从菜单和抽屉里来的，种类已经定了（详情-23）。 */
export interface Connecting {
  from: Target;
  to: Target;
  only?: "order" | "soft";
}

const CHOICES: Record<LinkKind, string> = { order: "排先后", move: "移到这一条", take: "移过来", merge: "并入这一条", soft: "只是有关联" };
const EMPTIED = [
  { value: "keep", text: "留着" },
  { value: "delete", text: "一起删除" },
] as const;
type Emptied = (typeof EMPTIED)[number]["value"];

interface Ends {
  from: Place;
  to: Place;
}

const nameOf = (stream: Place["stream"]) => stream?.title ?? "未命名任务流";
/** 合并后留下的名称：留下的那条没有名称时，用另一条的。 */
const mergedName = (keep: Place, drop: Place) => keep.stream?.title ?? nameOf(drop.stream);
/** 移动时，谁移到哪里。 */
const moving = (kind: LinkKind, { from, to }: Ends) => (kind === "move" ? { one: from, into: to } : { one: to, into: from });

function movedText(workspace: Workspace, kind: LinkKind, ends: Ends): string {
  const { one, into } = moving(kind, ends);
  const count = groupOf(workspace, one.task?.id ?? "").ids.length;
  const who = count > 1 ? `和跟它连在一起的，一共 ${count} 个任务` : "";
  return `“${titleOf(one)}”${who}移到“${nameOf(into.stream)}”`;
}

/** 这样连会怎样（详情-24）。 */
function resultOf(workspace: Workspace, kind: LinkKind, ends: Ends): string {
  const { from, to } = ends;
  const same = from.stream?.id === to.stream?.id;
  switch (kind) {
    case "order":
      return same ? `先做“${titleOf(from)}”，再做“${titleOf(to)}”` : `两条任务流合并，留下“${mergedName(from, to)}”`;
    case "merge":
      return `两条任务流合并，留下“${mergedName(to, from)}”`;
    case "soft":
      return from.stream && to.stream && !same ? "两条任务流都不变" : "只表示有关，别的都不变";
    default:
      return movedText(workspace, kind, ends);
  }
}

/** 移走后会空、又写过内容的那条任务流，要问怎么办（详情-28）。 */
function emptiedBy(workspace: Workspace, kind: LinkKind, ends: Ends) {
  if (kind !== "move" && kind !== "take") return null;
  const { one } = moving(kind, ends);
  const { task, stream } = one;
  return task && stream && groupOf(workspace, task.id).rest === 0 && !isBlankStream(workspace, stream.id) ? stream : null;
}

interface Answer {
  kind: LinkKind;
  about: string;
  emptied: Emptied;
}

/** 要执行的操作，和做完后的提示（详情-12）。 */
function commandFor({ from, to }: Connecting, ends: Ends, { kind, about, emptied }: Answer): { command: AnyCommand; text: string } {
  const description = about.trim() || null;
  const merged = ends.from.stream?.id !== ends.to.stream?.id;
  switch (kind) {
    case "order":
      return { command: { name: "link-tasks", input: { fromTaskId: from.id, toTaskId: to.id, description } }, text: merged ? "已连接，两条任务流合并成一条" : "已连接" };
    case "soft":
      return {
        command: { name: "add-soft-link", input: { id: crypto.randomUUID(), fromType: from.type, fromId: from.id, toType: to.type, toId: to.id, description } },
        text: `已关联“${titleOf(ends.to)}”`,
      };
    case "merge":
      return { command: { name: "merge-streams", input: { id: from.id, intoId: to.id } }, text: `已并入“${mergedName(ends.to, ends.from)}”` };
    default: {
      const { one, into } = moving(kind, ends);
      return { command: { name: "move-task", input: { id: one.task?.id ?? "", streamId: into.stream?.id ?? "", emptied } }, text: `已移到“${nameOf(into.stream)}”` };
    }
  }
}

function EmptiedField({ workspace, stream, value, onChange }: { workspace: Workspace; stream: NonNullable<Place["stream"]>; value: Emptied; onChange: (value: Emptied) => void }) {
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
  return only ? { target: to, kinds: [only], prefer: only } : connectionOf(workspace, from, to);
}

/** 连接弹窗：选怎么连，写说明，看清结果再确定（详情-22 到 详情-28）。 */
export function ConnectDialog({ workspace, connecting, onClose }: { workspace: Workspace; connecting: Connecting; onClose: () => void }) {
  const { from, to } = connecting;
  const [connection] = useState(() => connectionFor(workspace, connecting));
  const [answer, setAnswer] = useState<Answer>(() => ({
    kind: connection?.prefer ?? "soft",
    // 原来有软关联的，说明先填好，改成先后时不会丢（连接-5）。
    about: softLinkBetween(workspace, from, to)?.description ?? "",
    emptied: "keep",
  }));
  const ends = { from: placeOf(workspace, from.type, from.id), to: placeOf(workspace, to.type, to.id) };
  if (!connection || !ends.from || !ends.to) return null;
  const both: Ends = { from: ends.from, to: ends.to };
  const { kind, about, emptied } = answer;
  const change = (part: Partial<Answer>) => setAnswer({ ...answer, ...part });
  const writable = kind === "order" || kind === "soft";
  const empty = emptiedBy(workspace, kind, both);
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
          {writable && <TextField key={kind} focused label="说明，可以不写" value={about} onChange={(text) => change({ about: text })} maxLength={MAX_ABOUT} onEnter={onEnter} />}
          {empty && <EmptiedField workspace={workspace} stream={empty} value={emptied} onChange={(next) => change({ emptied: next })} />}
        </>
      )}
    </FormDialog>
  );
}
