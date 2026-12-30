import {
  localDay,
  PAST_RANGES,
  type PastNews,
  pastMarks,
  pastNews,
  type PastRange,
  pastScene,
  type PastScene,
  type PastStatus,
  pastTimes,
  rangeStart,
  type Task,
  tallyOf,
  type Workspace,
} from "@sagnex/domain";
import { useCallback, useMemo, useRef } from "react";
import { setPastView, usePastView } from "@/data/past-view";
import { useToday } from "@/data/use-today";
import { STATUS_TEXT } from "@/design";
import { Blank, Button, closePopovers, IconButton, type MapCard, type Openness, Page, Picker, Player, Segments, Tally, type TaskLook, TimeMap, type TimeMapHandle, TimeTrack } from "@/ui";
import { apart, createPace } from "./pace";
import { mapCards, mapLinks } from "./past-map";
import { NewsRoll } from "./PastNews";
import styles from "./PastPage.module.css";
import { PastTask, PastTaskHead } from "./PastTask";
import { type Clock, useClock, useClockAt } from "./use-clock";

const RANGE_TEXT: Record<PastRange, string> = { month: "本月", quarter: "近三个月", year: "今年", all: "全部" };
const RANGES = PAST_RANGES.map((value) => ({ value, text: RANGE_TEXT[value] }));
const SPEEDS = ["0.5", "1", "2"].map((value) => ({ value, text: `${value}x` }));
const EVERY_CARD = "";

const dayStart = (at: number) => new Date(at).setHours(0, 0, 0, 0);
const startOf = (day: string) => new Date(`${day}T00:00`).getTime();
const NOON_MS = 43_200_000;

function Track({ clock, news }: { clock: Clock; news: readonly PastNews[] }) {
  const at = useClockAt(clock, (now) => now);
  const { start, end } = clock;
  const marks = useMemo(
    () => [...pastMarks(news, localDay(new Date(start)))].map(([day, status]) => ({ id: day, at: Math.min(end, startOf(day) + NOON_MS), status })),
    [news, start, end],
  );
  const seek = (next: number) => {
    closePopovers();
    clock.seek(next);
  };
  return <TimeTrack start={start} end={end} at={at} text={localDay(new Date(at))} marks={marks} onSeek={seek} />;
}

/** 过去-6：上方的时间范围、只看哪张卡片、当时的数量。 */
function Top({ cards, chosen, scene, taskIds }: { cards: readonly MapCard[]; chosen: string | null; scene: PastScene; taskIds: readonly string[] }) {
  const { range } = usePastView();
  const { in_progress, paused, done, total } = tallyOf(scene, taskIds);
  const options = [{ value: EVERY_CARD, text: "所有卡片" }, ...cards.map(({ id, title }) => ({ value: id, text: title }))];
  return (
    <div className={styles.top}>
      <Segments label="时间范围" value={range} options={RANGES} onChange={(next) => setPastView({ range: next })} />
      <Picker label="只看哪张卡片" search="搜索卡片" value={chosen ?? EVERY_CARD} options={options} onChange={(id) => setPastView({ cardId: id || null })} />
      <span className={styles.space} />
      <Tally
        items={[
          { status: "in_progress", text: `进行中 ${in_progress}` },
          { status: "paused", text: `已暂停 ${paused}` },
          { status: "done", text: `已完成 ${done}/${total}` },
        ]}
      />
    </div>
  );
}

function Extras({ onFit }: { onFit: () => void }) {
  const { speed, whole } = usePastView();
  return (
    <>
      <Segments label="速度" value={String(speed)} options={SPEEDS} onChange={(next) => setPastView({ speed: Number(next) })} />
      <Button small icon="eye" on={whole} data-tip="显示清楚所有任务，包括那时还没有的" onClick={() => setPastView({ whole: !whole })}>
        全貌
      </Button>
      <IconButton icon="arrange" label="看全部" onClick={onFit} />
    </>
  );
}

/** 卡片名称右边的小字：当时做完了几个，当时是不是已经归档。 */
function hintsOf(cards: readonly MapCard[], scene: PastScene): Map<string, string> {
  return new Map(
    cards.map(({ id, lanes }) => {
      const { done, total } = tallyOf(scene, lanes.flatMap((lane) => lane.ids));
      return [id, `${total > 0 ? `${done}/${total}` : ""}${scene.archived.has(id) ? " · 已归档" : ""}`];
    }),
  );
}

/** 这段时间里要说的事，每件在哪一刻出现，播放时哪里快哪里慢。 */
function useSaid(news: readonly PastNews[], chosen: string | null, start: number, end: number) {
  return useMemo(() => {
    const said = news.filter((row) => Date.parse(row.at) >= start && Date.parse(row.at) <= end && (!chosen || row.place.card.id === chosen));
    const moments = apart(said.map((row) => Date.parse(row.at)));
    return { said, moments, pace: createPace(moments, start, end) };
  }, [news, chosen, start, end]);
}

function Replay({ workspace, cards }: { workspace: Workspace; cards: readonly MapCard[] }) {
  const today = useToday();
  const { range, cardId, speed, whole } = usePastView();
  const map = useRef<TimeMapHandle>(null);
  const chosen = cards.some((card) => card.id === cardId) ? cardId : null;
  const { times, news, links } = useMemo(() => {
    const moments = pastTimes(workspace).map((time) => Date.parse(time));
    return { times: moments, news: pastNews(workspace), links: mapLinks(workspace) };
  }, [workspace]);
  const start = startOf(rangeStart(range, today, localDay(new Date(times[0] ?? 0))));
  const end = new Date(startOf(today)).setHours(24, 0, 0, 0) - 1;
  const { said, moments, pace } = useSaid(news, chosen, start, end);
  const clock = useClock(start, end, speed, pace);
  const current = useClockAt(clock, (now) => moments.findLastIndex((time) => time <= now));
  const saying = said[current];
  // 只在有事发生或换了一天时才变，画面据此更新。
  const moment = useClockAt(clock, (now) => Math.max(dayStart(now), times.findLast((time) => time <= now) ?? 0));
  const at = new Date(moment).toISOString();
  const scene = useMemo(() => pastScene(workspace, at), [workspace, at]);
  const shown = useMemo(() => cards.filter((card) => !chosen || card.id === chosen), [cards, chosen]);
  const taskIds = shown.flatMap((card) => card.lanes.flatMap((lane) => lane.ids));
  const near = useMemo(() => new Set(links.filter(({ ends }) => ends.some((end) => end.cardId === chosen)).flatMap(({ ends }) => ends.map((end) => end.cardId))), [links, chosen]);
  const cardOf = useMemo(() => new Map(cards.flatMap(({ id, lanes }) => lanes.flatMap((lane) => lane.ids.map((task) => [task, id] as const)))), [cards]);
  const { tasks, look } = useMemo(() => {
    const statusOf = (id: string) => scene.status.get(id) ?? null;
    const rowOf = new Map(workspace.tasks.map((task) => [task.id, task]));
    const aboutOf = (status: PastStatus) => (status ? STATUS_TEXT[status] : "那时还没有");
    const parts: TaskLook = {
      head: (id) => <PastTaskHead task={rowOf.get(id) as Task} status={statusOf(id)} />,
      content: (id) => <PastTask workspace={workspace} task={rowOf.get(id) as Task} status={statusOf(id)} cardId={cardOf.get(id) ?? ""} at={at} />,
    };
    return { tasks: workspace.tasks.map(({ id, title }) => ({ id, title, about: aboutOf(statusOf(id)) })), look: parts };
  }, [workspace, scene, cardOf, at]);
  const toggle = () => {
    closePopovers();
    clock.toggle();
  };

  const { pause, hold } = clock;
  const onLook = useCallback(
    (id: string, state: Openness) => {
      if (state === "pinned") pause();
      hold(id, state === "peek");
    },
    [pause, hold],
  );
  const showAll = () => {
    if (chosen) setPastView({ cardId: null });
    else map.current?.fit();
  };
  const goTo = (index: number, panel: Element | null) => {
    clock.seek(moments[index] ?? end);
    const task = said[index]?.place.task;
    if (task) map.current?.reveal(task.id, panel);
  };

  return (
    <main className={styles.page}>
      <TimeMap
        handle={map}
        cards={cards}
        tasks={tasks}
        status={scene.status}
        hints={hintsOf(cards, scene)}
        archived={scene.archived}
        links={links}
        look={look}
        linked={scene.links}
        chosen={chosen}
        near={near}
        mark={saying?.place.task ? { id: saying.place.task.id, key: saying.id } : null}
        whole={whole}
        speed={speed}
        jumps={clock.jumps}
        onLook={onLook}
        onPickCard={(id) => setPastView({ cardId: id })}
      />
      <Top cards={cards} chosen={chosen} scene={scene} taskIds={taskIds} />
      <div className={styles.bottom}>
        <NewsRoll news={said} current={current} today={today} onOpen={clock.pause} onChoose={goTo} />
        <Player playing={clock.playing} onToggle={toggle} date={localDay(new Date(moment))} track={<Track clock={clock} news={news} />}>
          <Extras onFit={showAll} />
        </Player>
      </div>
    </main>
  );
}

/** “过去”页：位置固定不动，时间在上面流过。这一页只能看。 */
export function PastPage({ workspace }: { workspace: Workspace }) {
  const cards = useMemo(() => mapCards(workspace), [workspace]);
  if (cards.length > 0) return <Replay workspace={workspace} cards={cards} />;
  return (
    <Page>
      <Blank title="还没有可以回看的内容" about="新建卡片、加上任务之后，每一步都会记在这里" />
    </Page>
  );
}
