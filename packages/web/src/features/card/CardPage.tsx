import { buildCardDetail, type CardDetail, type DetailStream, placeOf, type TaskPlace, type Workspace, type Ymd } from "@sagnex/domain";
import { useMemo, useState } from "react";
import { openCard, openPage, type Route, type Target } from "@/data/route";
import { useToday } from "@/data/use-today";
import { Banner, BarSpace, Blank, Button, Divider, LinkArea, Page, TopBar } from "@/ui";
import { CreateStreamDialog } from "../shared/CreateStreamDialog";
import { CreateTaskDialog } from "../shared/CreateTaskDialog";
import { BackButton, CardBar } from "./CardBar";
import { CardHero } from "./CardHero";
import { linkLines, targetOf } from "./connect";
import { ConnectDialog, type Connecting } from "./ConnectDialog";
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
      <Page>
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
  jump: number;
  showDone: boolean;
  showArchived: boolean;
  onNewStream: () => void;
}

/** 没做完的在上面；全部做完的、已归档的打开后放在最下面，用细线隔开（详情-8、详情-14）。 */
function Lanes({ detail, showArchived, onNewStream, ...rest }: LanesProps) {
  const { card, summary, streams, finished, archived } = detail;
  const { open, showDone, onShowDone } = rest;
  const locked = card.archivedAt !== null;
  const lanes = (rows: readonly DetailStream[]) => rows.map((row) => <StreamLane key={row.stream.id} {...rest} lane={row} cardArchived={locked} />);
  // 正在看一条全部做完的任务流时，它自己要显示出来。
  const shown = finished.filter(({ stream }) => showDone || open?.id === stream.id);
  const old = showArchived ? archived : [];
  return (
    <>
      {lanes(streams)}
      {streams.length + finished.length === 0 && (
        <Blank title="还没有任务流" about="把要做的几件事写在一起，有没有先后都可以">
          {!locked && (
            <Button kind="primary" icon="plus" onClick={onNewStream}>
              新建第一条任务流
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

/** 正在填写什么：新建任务流、在某个位置新建任务，或者连接两样已有的东西。 */
type Adding = "stream" | TaskPlace | Connecting;

function AddDialog({ adding, ...rest }: { workspace: Workspace; cardId: string; adding: Adding; onClose: () => void }) {
  if (adding === "stream") return <CreateStreamDialog cardId={rest.cardId} onClose={rest.onClose} />;
  if ("from" in adding) return <ConnectDialog workspace={rest.workspace} connecting={adding} onClose={rest.onClose} />;
  return <CreateTaskDialog {...rest} place={adding} />;
}

/** 卡片详情：上面是概况，下面每条任务流一段，右边是抽屉。 */
export function CardPage({ workspace, route: { cardId, open, edit, jump } }: { workspace: Workspace; route: CardRoute }) {
  const today = useToday();
  const detail = useMemo(() => buildCardDetail(workspace, cardId), [workspace, cardId]);
  const [adding, setAdding] = useState<Adding | null>(null);
  const opened = openedIn(workspace, cardId, open);
  const close = () => openCard(cardId);
  const done = useReveal(opened?.place.task?.status === "done", close);
  const old = useReveal(Boolean(opened?.place.stream?.archivedAt), close);
  if (!detail) return <Missing />;

  const shared = { workspace, today, onNewTask: setAdding, onConnect: setAdding };
  const oldDone = old.on ? detail.archived.reduce((sum, row) => sum + row.summary.done, 0) : 0;
  return (
    <>
      <CardBar
        workspace={workspace}
        detail={detail}
        done={{ on: done.on, count: detail.summary.done + oldDone, onToggle: done.toggle }}
        archived={{ on: old.on, count: detail.archived.length, onToggle: old.toggle }}
        onNewStream={() => setAdding("stream")}
      />
      <Page beside={opened !== null}>
        {detail.card.archivedAt && <Banner>这张卡片已归档，只能看，不能改。要修改请先恢复。</Banner>}
        <CardHero workspace={workspace} detail={detail} />
        <LinkArea targetsOf={(from) => linkLines(workspace, from)} onLink={(from, to) => setAdding({ from: targetOf(workspace, from), to: targetOf(workspace, to) })}>
          <Lanes {...shared} detail={detail} open={opened?.open ?? null} jump={jump} showDone={done.on} showArchived={old.on} onShowDone={done.toggle} onNewStream={() => setAdding("stream")} />
        </LinkArea>
      </Page>
      {opened && <ItemDrawer {...shared} target={opened.open} place={opened.place} edit={edit} onClose={close} />}
      {adding && <AddDialog workspace={workspace} cardId={cardId} adding={adding} onClose={() => setAdding(null)} />}
    </>
  );
}
