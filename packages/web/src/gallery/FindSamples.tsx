import { useState } from "react";
import { Button, FindBar, FindBox, Finder, type GraphEdge, GraphCard, GraphMap, IconButton, OverviewCard, Picker, Segments, showToast } from "@/ui";
import { OVERVIEW } from "./samples";
import { Section } from "./Section";

const say = (text: string) => () => showToast(text);
const CARDS = OVERVIEW.slice(0, 5);
const PAIRS = [[0, 1, 1], [0, 2, 2], [1, 3, 4], [2, 4, 1]] as const;

const edges: GraphEdge[] = PAIRS.map(([a, b, count]) => ({
  id: `${a} ${b}`,
  a: String(a),
  b: String(b),
  count,
  title: `“${CARDS[a]?.title}”和“${CARDS[b]?.title}”`,
  groups: [{ items: Array.from({ length: count }, (_, at) => ({ id: String(at), text: `关联 ${at + 1}`, icon: "link" as const, onChoose: say("打开这一项") })) }],
}));

const nodes = CARDS.map((card, index) => ({
  id: String(index),
  title: card.title,
  quiet: index === 4,
  content: <GraphCard {...card} outside={index === 4} onOpen={say(`打开卡片“${card.title}”`)} />,
  preview: <OverviewCard {...card} preview onOpen={say(`打开卡片“${card.title}”`)} />,
}));

/** 只有“全部”和搜索用到的零件。 */
export function FindSamples() {
  const [text, setText] = useState("");
  const [chips, setChips] = useState(["进行中", "学习"]);
  const [sort, setSort] = useState<"a" | "b">("a");
  const [view, setView] = useState<"cards" | "graph">("graph");
  const [moved, setMoved] = useState<ReadonlyMap<string, { x: number; y: number }>>(new Map());
  const [searching, setSearching] = useState(false);
  return (
    <Section title="查找和关系图" about="选好的条件是搜索框里的小块；关系图里两张卡片之间只有一条线，2 个以上写数字；不符合筛选的变淡。">
      <FindBar label="查找示例">
        <FindBox
          label="搜索卡片、任务或备注"
          value={text}
          onChange={setText}
          chips={chips.map((name) => ({ id: name, text: name, onRemove: () => setChips(chips.filter((other) => other !== name)) }))}
        >
          <IconButton icon="star" label="保存这组筛选" onClick={say("筛选已保存")} />
          <Button small icon="filter">
            筛选
          </Button>
        </FindBox>
        <Picker label="示例排序" icon="sort" value={sort} options={[{ value: "a", text: "按优先级" }, { value: "b", text: "按新建时间" }]} onChange={setSort} />
        <Segments label="显示方式" value={view} options={[{ value: "cards", text: "卡片" }, { value: "graph", text: "关系图" }]} onChange={setView} />
        <Button onClick={() => setSearching(true)}>打开搜索</Button>
      </FindBar>
      <GraphMap nodes={nodes} edges={edges} moved={moved} onMove={(id, to) => setMoved(new Map(moved).set(id, to))} />
      {searching && (
        <Finder
          title="搜索"
          search="搜索卡片"
          onClose={() => setSearching(false)}
          find={(query) => [{ items: OVERVIEW.filter(({ title }) => title.includes(query)).map(({ title }) => ({ id: title, text: title, icon: "card", onChoose: say(title) })) }]}
        />
      )}
    </Section>
  );
}
