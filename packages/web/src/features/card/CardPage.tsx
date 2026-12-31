import { buildCardDetail, type CardDetail, type DetailStream, placeOf, type TaskPlace, type Workspace, type Ymd } from "@sagnex/domain";
import { useMemo, useState } from "react";
import { openCard, openPage, type Route, type Target } from "@/data/route";
import { useToday } from "@/data/use-today";
import { Banner, BarSpace, Blank, Button, Divider, LinkArea, Page, TopBar } from "@/ui";
import { CreateTaskDialog } from "../shared/CreateTaskDialog";
import { BackButton, CardBar } from "./CardBar";
import { CardHero } from "./CardHero";
import { dropLink, linkLines } from "./connect";
import { ItemDrawer } from "./ItemDrawer";
import { type LaneActions, StreamLane } from "./StreamLane";

type CardRoute = Extract<Route, { page: "card" }>;

function Missing() {
  return (
    <>
      <TopBar>
        <BackButton />
        <BarSpace />
      </TopBar>
      <Page reading>
        <Blank title="这张卡片已经不在了" about="可能已经删除，或者新建后又撤销了">
          <Button onClick={() => openPage({ page: "focus" })}>去“聚焦”</Button>
        </Blank>
      </Page>
    </>
  );
}

/** 一开始收起，点了才显示的内容。正开着抽屉看其中一项时也要显示，否则看不到选中的是哪个。 */
function useReveal(needed: boolean, onHide: () => void) {
  const [chosen, setChosen] = useState(false);
  const on = chosen || needed;
  const toggle = () => {
    setChosen(!on);
    if (on && needed) onHide();
  };
  return { on, toggle };
}

interface LanesProps extends LaneActions {
  workspace: Workspace;
  detail: CardDetail;
  today: Ymd;
  open: Target | null;
  showDone: boolean;
  showArchived: boolean;
}

/** 没做完的在上面；全部做完的、已归档的打开后放在最下面，用细线隔开（详情-8、详情-14）。 */
function Lanes({ detail, showArchived, ...rest }: LanesProps) {
  const { card, summary, streams, finished, archived } = detail;
  const { open, showDone, onNewTask, onShowDone } = rest;
  const locked = card.archivedAt !== null;
  const lanes = (rows: readonly DetailStream[]) => rows.map((row) => <StreamLane key={row.stream.id} {...rest} lane={row} cardArchived={locked} />);
  // 正在看一条全部做完的任务流时，它自己要显示出来。
  const shown = finished.filter(({ stream }) => showDone || open?.id === stream.id);
  const old = showArchived ? archived : [];
  return (
    <>
      {lanes(streams)}
      {streams.length + finished.length === 0 && (
        <Blank title="还没有任务" about="想一想第一步是什么，不用大，能马上开始就行">
          {!locked && (
            <Button kind="primary" icon="plus" onClick={() => onNewTask({ kind: "new-stream", cardId: card.id })}>
              添加第一个任务
            </Button>
          )}
        </Blank>
      )}
      {streams.length + shown.length === 0 && finished.length > 0 && (
        <Blank title={`${summary.done} 个任务全部完成`} about="已完成的任务现在是收起的">
          <Button icon="check" onClick={onShowDone}>
            显示已完成
          </Button>
        </Blank>
      )}
      {shown.length > 0 && <Divider title="已全部完成的任务流" count={finished.length} />}
      {lanes(shown)}
      {old.length > 0 && <Divider title="已归档的任务流" count={old.length} />}
      {lanes(old)}
    </>
  );
}

/** 抽屉里打开的那一项。已经不在了，或者不在这张卡片里，就不打开。 */
function openedIn(workspace: Workspace, cardId: string, open: Target | null) {
  const place = open && placeOf(workspace, open.type, open.id);
  return open && place?.card.id === cardId ? { open, place } : null;
}

/** 卡片详情：上面是概况，下面每条任务流一段，右边是抽屉。 */
export function CardPage({ workspace, route: { cardId, open, edit } }: { workspace: Workspace; route: CardRoute }) {
  const today = useToday();
  const detail = useMemo(() => buildCardDetail(workspace, cardId), [workspace, cardId]);
  const [newTask, setNewTask] = useState<TaskPlace | null>(null);
  const opened = openedIn(workspace, cardId, open);
  const close = () => openCard(cardId);
  const done = useReveal(opened?.place.task?.status === "done", close);
  const old = useReveal(Boolean(opened?.place.stream?.archivedAt), close);
  if (!detail) return <Missing />;

  const shared = { workspace, today, onNewTask: setNewTask };
  const oldDone = old.on ? detail.archived.reduce((sum, row) => sum + row.summary.done, 0) : 0;
  return (
    <>
      <CardBar
        workspace={workspace}
        detail={detail}
        done={{ on: done.on, count: detail.summary.done + oldDone, onToggle: done.toggle }}
        archived={{ on: old.on, count: detail.archived.length, onToggle: old.toggle }}
        onNewTask={() => setNewTask({ kind: "new-stream", cardId })}
      />
      <Page reading beside={opened !== null}>
        {detail.card.archivedAt && <Banner>这张卡片已归档，只能看，不能改。要修改请先恢复。</Banner>}
        <CardHero workspace={workspace} detail={detail} />
        <LinkArea targetsOf={(from) => linkLines(workspace, from)} onLink={(from, to) => dropLink(workspace, from, to)}>
          <Lanes {...shared} detail={detail} open={opened?.open ?? null} showDone={done.on} showArchived={old.on} onShowDone={done.toggle} />
        </LinkArea>
      </Page>
      {opened && <ItemDrawer {...shared} target={opened.open} place={opened.place} edit={edit} onClose={close} />}
      {newTask && <CreateTaskDialog workspace={workspace} cardId={cardId} place={newTask} onClose={() => setNewTask(null)} />}
    </>
  );
}
