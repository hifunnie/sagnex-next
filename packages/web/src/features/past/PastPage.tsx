import {
  captionAt,
  localDay,
  PAST_RANGES,
  type PastCaption,
  type PastNews,
  pastMarks,
  pastNews,
  type PastRange,
  pastScene,
  type PastScene,
  pastTimes,
  rangeStart,
  tallyOf,
  type Workspace,
} from "@sagnex/domain";
import { useMemo, useRef } from "react";
import { setPastView, usePastView } from "@/data/past-view";
import { useToday } from "@/data/use-today";
import { STATUS_TEXT } from "@/design";
import { Blank, Button, Caption, closePopovers, IconButton, type MapCard, Page, Picker, Player, Segments, Tally, TimeMap, type TimeMapHandle, TimeTrack } from "@/ui";
import { mapCards, mapLinks } from "./past-map";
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

const VERBS = { done: "完成", in_progress: "开始", paused: "暂停", todo: "改回待开始" } as const;

/** 过去-8：当天最重要的一件事。 */
function News({ caption, idle }: { caption: PastCaption | null; idle: boolean }) {
  if (!caption) return <Caption text={idle ? "这天没有在做的事" : null} />;
  const { place, status, text } = caption.main;
  const title = place.task?.title ?? place.stream?.title ?? place.card.title;
  return (
    <Caption verb={status ? VERBS[status] : "备注"} status={status} title={title} text={text}>
      {caption.count > 1 && `等 ${caption.count} 项`}
    </Caption>
  );
}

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
  const { speed, future } = usePastView();
  return (
    <>
      <Segments label="速度" value={String(speed)} options={SPEEDS} onChange={(next) => setPastView({ speed: Number(next) })} />
      <Button small icon="eye" on={future} data-tip="显示那时还没有的任务" onClick={() => setPastView({ future: !future })}>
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

function Replay({ workspace, cards }: { workspace: Workspace; cards: readonly MapCard[] }) {
  const today = useToday();
  const { range, cardId, speed, future } = usePastView();
  const map = useRef<TimeMapHandle>(null);
  const chosen = cards.some((card) => card.id === cardId) ? cardId : null;
  const { times, news, links } = useMemo(() => {
    const moments = pastTimes(workspace).map((time) => Date.parse(time));
    return { times: moments, news: pastNews(workspace), links: mapLinks(workspace) };
  }, [workspace]);
  const start = startOf(rangeStart(range, today, localDay(new Date(times[0] ?? 0))));
  const clock = useClock(start, new Date(startOf(today)).setHours(24, 0, 0, 0) - 1, speed);
  // 只在有事发生或换了一天时才变，画面据此更新。
  const moment = useClockAt(clock, (now) => Math.max(dayStart(now), times.findLast((time) => time <= now) ?? 0));
  const at = new Date(moment).toISOString();
  const scene = useMemo(() => pastScene(workspace, at), [workspace, at]);
  const shown = useMemo(() => cards.filter((card) => !chosen || card.id === chosen), [cards, chosen]);
  const taskIds = shown.flatMap((card) => card.lanes.flatMap((lane) => lane.ids));
  const caption = captionAt(chosen ? news.filter((row) => row.place.card.id === chosen) : news, at);
  const near = useMemo(() => new Set(links.filter(({ ends }) => ends.some((end) => end.cardId === chosen)).flatMap(({ ends }) => ends.map((end) => end.cardId))), [links, chosen]);
  const cardOf = useMemo(() => new Map(cards.flatMap(({ id, lanes }) => lanes.flatMap((lane) => lane.ids.map((task) => [task, id] as const)))), [cards]);
  const tasks = workspace.tasks.map((task) => {
    const status = scene.status.get(task.id) ?? null;
    return {
      id: task.id,
      title: task.title,
      about: status ? STATUS_TEXT[status] : "那时还没有",
      head: () => <PastTaskHead task={task} status={status} />,
      content: () => <PastTask workspace={workspace} task={task} status={status} cardId={cardOf.get(task.id) ?? ""} at={at} />,
    };
  });
  const toggle = () => {
    closePopovers();
    clock.toggle();
  };

  return (
    <main className={styles.page}>
      <TimeMap
        handle={map}
        cards={cards}
        tasks={tasks}
        status={scene.status}
        noted={scene.noted}
        hints={hintsOf(cards, scene)}
        links={links.filter((link) => scene.links.has(link.id))}
        chosen={chosen}
        near={near}
        future={future}
        speed={speed}
        jumps={clock.jumps}
        onOpen={clock.pause}
      />
      <Top cards={cards} chosen={chosen} scene={scene} taskIds={taskIds} />
      <div className={styles.bottom}>
        <News caption={caption} idle={tallyOf(scene, taskIds).in_progress === 0} />
        <Player playing={clock.playing} onToggle={toggle} date={localDay(new Date(moment))} track={<Track clock={clock} news={news} />}>
          <Extras onFit={() => map.current?.fit()} />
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
