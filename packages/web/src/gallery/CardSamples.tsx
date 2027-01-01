import { useState } from "react";
import { FocusCard, FoldedTasks, GraphCard, Menu, NotesPopover, OverviewCard, showToast, StreamNode, TaskNode } from "@/ui";
import styles from "./Gallery.module.css";
import { FOCUS, NODES, NOTES, OVERVIEW, TODAY } from "./samples";
import { Row, Section } from "./Section";

const say = (text: string) => () => showToast(text);

function FocusSample({ sample }: { sample: (typeof FOCUS)[number] }) {
  const { streams, tasks, ...rest } = sample;
  const [stream, setStream] = useState(0);
  const [at, setAt] = useState(0);
  const [notes, setNotes] = useState(NOTES);
  const [text, setText] = useState<string | null>(null);
  const task = tasks[at];
  if (!task) return null;
  return (
    <FocusCard
      {...rest}
      today={TODAY}
      task={task}
      streamAt={{ index: stream, count: streams, onChange: setStream }}
      taskAt={{ index: at, count: tasks.length, onChange: setAt }}
      notes={
        <NotesPopover
          notes={notes}
          today={TODAY}
          writer={{
            text,
            start: () => setText(""),
            change: setText,
            cancel: () => setText(null),
            save: () => {
              setNotes([{ id: String(notes.length), content: text ?? "", createdAt: `${TODAY}T04:00:00.000Z`, updatedAt: null }, ...notes]);
              setText(null);
            },
          }}
        />
      }
      onOpenCard={say(`打开卡片“${rest.title}”`)}
      onOpenTask={say(`打开任务“${task.title}”`)}
      onNeighbor={say("切换到这个任务")}
    />
  );
}

const cardMenu = (
  <Menu
    label="卡片操作"
    groups={[
      {
        items: [
          { id: "add", text: "添加任务", icon: "plus", onChoose: say("添加任务") },
          { id: "archive", text: "归档", icon: "archive", onChoose: say("归档") },
        ],
      },
      { items: [{ id: "delete", text: "删除卡片", icon: "trash", danger: true, onChoose: say("删除卡片") }] },
    ]}
  />
);

export function CardSamples() {
  const [picked, setPicked] = useState("n2");
  return (
    <>
      <Section title="卡片" about="同一个底子，三种内容。底色只跟卡片状态走，所以同一张卡片在聚焦、全部、关系图里颜色一样。">
        <h3 className={styles.sub}>聚焦页</h3>
        <div className={styles.grid} data-testid="focus-cards">
          {FOCUS.map((sample) => (
            <FocusSample key={sample.title} sample={sample} />
          ))}
        </div>
        <h3 className={styles.sub}>全部页</h3>
        <div className={styles.grid} data-testid="overview-cards">
          {OVERVIEW.map((sample) => (
            <OverviewCard key={sample.title} {...sample} menu={cardMenu} onOpen={say(`打开卡片“${sample.title}”`)} first={{ text: "新建第一条任务流", onChoose: say("新建任务流") }} />
          ))}
        </div>
        <h3 className={styles.sub}>关系图</h3>
        <div className={styles.row} data-testid="graph-cards">
          {OVERVIEW.slice(0, 3).map((sample) => (
            <GraphCard key={sample.title} {...sample} onOpen={say(`打开卡片“${sample.title}”`)} />
          ))}
        </div>
      </Section>
      <Section title="任务和任务流" about="任务左边都有一根状态竖条，一眼能和卡片分开；任务流是最前面的节点，没有底色、边框和竖条。">
        <Row>
          <StreamNode stream={{ title: "开发上线", description: "先能用，再好看", status: "in_progress", done: 3, total: 7, notes: 1, links: 0 }} onOpen={say("打开任务流")} />
          <FoldedTasks count={3} onOpen={say("显示已完成的任务")} />
          {NODES.map((task) => (
            <TaskNode key={task.id} task={task} today={TODAY} selected={task.id === picked} onOpen={() => setPicked(task.id)} />
          ))}
        </Row>
      </Section>
    </>
  );
}
