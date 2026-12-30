import { useState } from "react";
import { Button, ColorDot, Dialog, ListPopover, Menu, PickButton, showProblem, showToast, StatusMark, TextField } from "@/ui";
import { FOCUS, TAGS } from "./samples";
import { Row, Sample, Section } from "./Section";

const TASKS = FOCUS.flatMap(({ title, before, after }) => [...before, ...after].map((task) => ({ ...task, card: title })));

function Lists() {
  const [tags, setTags] = useState<string[]>(["学习"]);
  const toggle = (id: string) => setTags(tags.includes(id) ? tags.filter((other) => other !== id) : [...tags, id]);
  return (
    <>
      <Sample name="操作列表">
        <Menu
          label="任务操作"
          side="start"
          groups={[
            {
              items: [
                { id: "edit", text: "编辑", icon: "edit", onChoose: () => showToast("编辑") },
                { id: "pause", text: "整卡暂停", icon: "pause", hint: "2 个", onChoose: () => showToast("已暂停 2 个任务", () => showToast("已撤销")) },
                { id: "resume", text: "一起恢复", icon: "undo", unavailable: "没有一起暂停过的任务", onChoose: () => showToast("不会出现") },
              ],
            },
            { items: [{ id: "delete", text: "删除任务", icon: "trash", danger: true, onChoose: () => showToast("任务已删除", () => showToast("已撤销")) }] },
          ]}
        />
      </Sample>
      <Sample name="能搜索的列表">
        <ListPopover
          title="选择任务"
          search="搜索任务"
          trigger={(props) => (
            <PickButton {...props} label="选择任务">
              选择任务
            </PickButton>
          )}
          groups={[
            {
              title: "这张卡片里的任务",
              items: TASKS.map(({ id, title, status, card }) => ({
                id,
                text: title,
                sub: card,
                lead: <StatusMark status={status} />,
                onChoose: () => showToast(`选了“${title}”`),
              })),
            },
          ]}
        />
      </Sample>
      <Sample name="可以连着选">
        <ListPopover
          title="标签"
          search="搜索标签"
          multiple
          trigger={(props) => (
            <PickButton {...props} label="标签" icon="tag">
              {tags.length > 0 ? tags.join("、") : "没有标签"}
            </PickButton>
          )}
          groups={[
            {
              items: Object.values(TAGS).map(({ id, name, color }) => ({
                id,
                text: name,
                lead: <ColorDot color={color} />,
                selected: tags.includes(id),
                onChoose: () => toggle(id),
              })),
            },
          ]}
        />
      </Sample>
    </>
  );
}

function SampleDialog({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState("");
  return (
    <Dialog
      title="删除任务"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>取消</Button>
          <Button
            kind="danger-fill"
            onClick={() => {
              onClose();
              showToast("任务已删除", () => showToast("已撤销"));
            }}
          >
            删除
          </Button>
        </>
      }
    >
      <TextField label="名称" value={name} onChange={setName} placeholder="弹窗里的输入框" />
      <Row>
        <Lists />
      </Row>
      <Button onClick={() => showToast("弹窗里的提示也能点到", () => showToast("已撤销"))}>在弹窗里显示提示</Button>
    </Dialog>
  );
}

export function FloatingSamples() {
  const [open, setOpen] = useState(false);
  return (
    <Section title="列表、弹窗和提示" about="点开的列表全站都是这一种。点外面或按 Esc 关闭，每次只关最上面一层。">
      <Row>
        <Lists />
        <Sample name="弹窗">
          <Button onClick={() => setOpen(true)}>打开弹窗</Button>
        </Sample>
        <Sample name="底部提示">
          <Row>
            <Button onClick={() => showToast("已保存")}>普通提示</Button>
            <Button onClick={() => showToast("已改为“已完成”", () => showToast("已撤销"))}>带撤销的提示</Button>
            <Button onClick={() => showProblem("连不上服务，这次改动还没有保存。", () => showToast("已保存"))}>没保存成功</Button>
          </Row>
        </Sample>
      </Row>
      {open && <SampleDialog onClose={() => setOpen(false)} />}
    </Section>
  );
}
