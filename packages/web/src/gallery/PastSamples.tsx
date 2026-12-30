import type { PastStatus } from "@sagnex/domain";
import { useState } from "react";
import { STATUS_TEXT } from "@/design";
import { Caption, Player, PopoverBody, Tally, TimeMap, TimeTrack } from "@/ui";
import styles from "./Gallery.module.css";
import { Section } from "./Section";

const END = 100;
const NAMES = { a: "收集数据", b: "写初稿", c: "做幻灯片", d: "彩排", e: "列出目标" };
const CARDS = [
  {
    id: "past-card",
    title: "年终总结汇报",
    lanes: [
      { ids: ["a", "b", "c", "d"], links: [{ from: "a", to: "b" }, { from: "b", to: "c" }, { from: "c", to: "d" }] },
      { ids: ["e"], links: [] },
    ],
  },
];
/** 示例里每一步从哪一刻开始 */
const statusOf = (at: number) =>
  new Map<string, PastStatus>([
    ["a", at > 20 ? "done" : "in_progress"],
    ["b", at > 50 ? "done" : at > 20 ? "in_progress" : "todo"],
    ["c", at > 50 ? "in_progress" : "todo"],
    ["d", at > 40 ? "todo" : null],
    ["e", at > 30 ? "paused" : "todo"],
  ]);

/** “过去”用的零件。拖时间条，看各种状态的样子；点播放，看怎么变过去。 */
export function PastSamples() {
  const [at, setAt] = useState(END);
  const [jumps, setJumps] = useState(0);
  const status = statusOf(at);
  const step = () => setAt(at >= END ? 0 : Math.min(END, at + 30));
  return (
    <Section title="过去" about="位置固定，时间在上面流过。只有正在做的任务展开成胶囊，露出名称。点播放按钮，一次走一段。">
      <div className={styles.past}>
        <TimeMap
          cards={CARDS}
          tasks={Object.entries(NAMES).map(([id, title]) => {
            const now = status.get(id);
            return { id, title, about: now ? STATUS_TEXT[now] : "那时还没有", head: () => title, content: () => <PopoverBody>截至当时的状态变化和备注</PopoverBody> };
          })}
          status={status}
          noted={new Set(["c"])}
          hints={new Map([["past-card", "2/5"]])}
          links={[]}
          chosen={null}
          near={new Set()}
          future
          speed={1}
          jumps={jumps}
          onOpen={() => undefined}
        />
      </div>
      <Caption verb="完成" status="done" title="写初稿" text="主管看过了">
        等 2 项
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
