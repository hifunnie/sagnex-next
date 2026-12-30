import type { PastStatus } from "@sagnex/domain";
import { useState } from "react";
import { STATUS_TEXT } from "@/design";
import { Caption, type NewsLine, NewsList, Player, PopoverBody, Tally, TimeMap, TimeTrack } from "@/ui";
import styles from "./Gallery.module.css";
import { Section } from "./Section";

const END = 100;
const NAMES = { a: "收集数据", b: "写初稿", c: "做幻灯片", d: "彩排", e: "列出目标", f: "写读后感" };
const CARDS = [
  {
    id: "past-card",
    title: "年终总结汇报",
    lanes: [
      { ids: ["a", "b", "c", "d"], links: [{ from: "a", to: "b" }, { from: "b", to: "c" }, { from: "c", to: "d" }] },
      { ids: ["e"], links: [] },
    ],
  },
  { id: "past-books", title: "年度阅读计划", lanes: [{ ids: ["f"], links: [] }] },
];
const LINKS = [
  { id: "one", text: "明年目标里包含阅读", ends: [{ cardId: "past-card", taskId: "e", name: "列出目标" }, { cardId: "past-books", taskId: null, name: "年度阅读计划" }] as const },
];
const LINKED = new Set(["one"]);
const NEWS: NewsLine[] = [
  { id: "one", day: "12-20", verb: "完成", status: "done", title: "收集数据", text: null },
  { id: "two", day: "12-21", verb: "开始", status: "in_progress", title: "写初稿", text: "数据齐了" },
  { id: "three", day: "12-22", verb: "暂停", status: "paused", title: "列出目标", text: "等主管确认方向" },
  { id: "four", day: "12-24", verb: "备注", status: null, title: "做幻灯片", text: "先做最简单的一版，配图以后再加" },
  { id: "five", day: "12-26", verb: "完成", status: "done", title: "写初稿", text: "主管看过了" },
];
const LOOK = { head: (id: string) => NAMES[id as keyof typeof NAMES], content: () => <PopoverBody>截至当时的状态变化和备注</PopoverBody> };
/** 示例里每一步从哪一刻开始 */
const statusOf = (at: number) =>
  new Map<string, PastStatus>([
    ["a", at > 20 ? "done" : "in_progress"],
    ["b", at > 50 ? "done" : at > 20 ? "in_progress" : "todo"],
    ["c", at > 50 ? "in_progress" : "todo"],
    ["d", at > 40 ? "todo" : null],
    ["e", at > 30 ? "paused" : "todo"],
    ["f", "todo"],
  ]);

/** “过去”用的零件。拖时间条，看各种状态的样子；点播放，看怎么变过去。 */
export function PastSamples() {
  const [at, setAt] = useState(END);
  const [jumps, setJumps] = useState(0);
  const [said, setSaid] = useState(2);
  const status = statusOf(at);
  const step = () => {
    setAt(at >= END ? 0 : Math.min(END, at + 30));
    setSaid((said + 1) % NEWS.length);
  };
  return (
    <Section title="过去" about="位置固定，时间在上面流过。正在做的任务放得下就露出名称，字幕说到的总是露出。点播放按钮，一次走一段。">
      <div className={styles.past}>
        <TimeMap
          cards={CARDS}
          tasks={Object.entries(NAMES).map(([id, title]) => {
            const now = status.get(id);
            return { id, title, about: now ? STATUS_TEXT[now] : "那时还没有" };
          })}
          look={LOOK}
          status={status}
          hints={new Map([["past-card", "2/5"]])}
          archived={new Set()}
          links={LINKS}
          linked={LINKED}
          chosen={null}
          near={new Set()}
          mark={{ id: "b", key: String(said) }}
          whole
          speed={1}
          jumps={jumps}
          onLook={() => undefined}
          onPickCard={() => undefined}
        />
      </div>
      <Caption lines={NEWS.slice(0, said + 1)} onOpen={() => undefined}>
        <NewsList lines={NEWS} current={said} onChoose={setSaid} />
      </Caption>
      <Player
        playing={false}
        onToggle={step}
        date="2026-12-30"
        track={
          <TimeTrack
            start={0}
            end={END}
            at={at}
            text="示例"
            marks={[
              { id: "one", at: 20, status: "done" },
              { id: "two", at: 30, status: "paused" },
            ]}
            onSeek={(next) => {
              setAt(next);
              setJumps(jumps + 1);
            }}
          />
        }
      >
        <Tally items={[{ status: "in_progress", text: "进行中 1" }, { status: "done", text: "已完成 2/5" }]} />
      </Player>
    </Section>
  );
}
