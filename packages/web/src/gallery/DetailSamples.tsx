import { useState } from "react";
import {
  AddButton,
  Banner,
  Button,
  Chip,
  Divider,
  Drawer,
  DrawerFold,
  DrawerSection,
  EmptySlot,
  FieldRow,
  FlowMap,
  FoldedTasks,
  Hero,
  Hint,
  IconButton,
  Inline,
  InlineTitle,
  Lane,
  LinkArea,
  LinkRow,
  ListPopover,
  Options,
  PlusButton,
  PriorityChip,
  RecordRow,
  showToast,
  StatusChip,
  StatusMark,
  StreamNode,
  TaskNode,
} from "@/ui";
import { NODES, TODAY } from "./samples";
import { Row, Sample, Section } from "./Section";

const say = (text: string) => () => showToast(text);

const REST = [
  { value: "join", text: "接上", about: "前一步直接连到后一步" },
  { value: "cut", text: "断开", about: "去掉先后，仍在这条任务流里" },
] as const;

const plus = (
  <ListPopover
    title="接着做什么"
    groups={[
      {
        items: [
          { id: "new", text: "新建后一步", icon: "plus", onChoose: say("新建后一步") },
          {
            id: "old",
            text: "连到已有的任务",
            icon: "merge",
            next: () => ({ title: "哪个是后一步", search: "搜索任务", groups: [{ items: [{ id: "a", text: "写第一篇文章", onChoose: say("已连接") }] }] }),
          },
        ],
      },
    ]}
    trigger={(props) => <PlusButton {...props} />}
  />
);

function SampleDrawer({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState("写文章页模板");
  return (
    <Drawer label="任务详情" icon="check" head="任务" itemId="sample" editName={null} onClose={onClose}>
      <InlineTitle label="名称" value={name} onChange={setName} />
      <FieldRow label="优先级">
        <PriorityChip priority="high" />
      </FieldRow>
      <DrawerSection
        title="前一步"
        count={1}
        action={
          <Button small icon="plus">
            添加
          </Button>
        }
      >
        <LinkRow lead={<StatusMark status="done" />} text="设计首页" sub="已完成" onOpen={say("打开“设计首页”")}>
          <IconButton icon="unlink" label="断开" onClick={say("已断开")} />
        </LinkRow>
      </DrawerSection>
      <DrawerSection title="后一步">
        <Hint>没有</Hint>
      </DrawerSection>
      <DrawerFold title="状态记录" count={2}>
        <RecordRow lead={<StatusMark status="in_progress" plain />} title="进行中" when="12-29 09:30">
          <Hint>素材齐了</Hint>
        </RecordRow>
        <RecordRow lead={<StatusMark status="paused" plain />} title="已暂停" when="12-27 18:00">
          <Hint>等素材</Hint>
        </RecordRow>
      </DrawerFold>
    </Drawer>
  );
}

/** 只有详情页用到的零件。 */
export function DetailSamples() {
  const [picked, setPicked] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [rest, setRest] = useState<(typeof REST)[number]["value"]>("join");
  const tasks = NODES.map((task) => ({
    id: task.id,
    tall: Boolean(task.description),
    content: <TaskNode task={task} today={TODAY} selected={task.id === picked} onOpen={() => setPicked(task.id)} plus={plus} />,
  }));
  const nodes = [{ id: "fold", folded: true, content: <FoldedTasks count={3} onOpen={say("显示已完成的任务")} /> }, ...tasks];
  const root = (
    <StreamNode
      stream={{ title: "开发上线", description: "先能用，再好看", status: "in_progress", done: 3, total: 7, notes: 0, links: 1 }}
      onOpen={say("打开任务流")}
      action={<IconButton icon="more" label="任务流操作" />}
      plus={<AddButton onClick={say("新建任务")} />}
    />
  );
  const [first, ...others] = NODES;
  const links = first ? [{ from: "fold", to: first.id }, ...others.map(({ id }) => ({ from: first.id, to: id }))] : [];
  return (
    <Section title="详情和抽屉" about="上面是卡片的概况，每条任务流一段；比屏幕宽的只在自己那一段里左右滚动。">
      <Hero title="搭建个人博客" about="把写过的东西放到自己的网站上" edit={<IconButton icon="edit" label="编辑卡片" />}>
        <Inline>
          <StatusChip status="in_progress" />
          <Chip>4/10 完成</Chip>
        </Inline>
      </Hero>
      <Banner>这张卡片已归档，只能看，不能改。要修改请先恢复。</Banner>
      <Lane label="示例任务流" selected={false}>
        <LinkArea targetsOf={() => new Map(others.map(({ id }, index) => [id, index % 2 ? "dashed" : "solid"]))} onLink={(_, to) => ({ title: "连成什么", groups: [{ items: [{ id: to, text: "作为后一步", icon: "merge", onChoose: say("已连接") }] }] })}>
          <FlowMap root={{ id: "stream", content: root }} nodes={nodes} links={links} selectedId={picked} />
        </LinkArea>
      </Lane>
      <Divider title="已全部完成的任务流" count={1} />
      <EmptySlot onClick={say("添加第一个任务")}>添加第一个任务</EmptySlot>
      <Row>
        <Sample name="带说明的选择">
          <Options label="它前后的任务怎么办？" value={rest} options={REST} onChange={setRest} />
        </Sample>
        <Button onClick={() => setOpen(true)}>打开抽屉</Button>
      </Row>
      {open && <SampleDrawer onClose={() => setOpen(false)} />}
    </Section>
  );
}
