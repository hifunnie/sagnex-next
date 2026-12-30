import { createPlacer, type Hit, recentCards, search, summarizeWorkspace, type Workspace } from "@sagnex/domain";
import { useEffect, useState } from "react";
import { createStore, useStore } from "@/base/store";
import { openCard } from "@/data/route";
import { Chip, Finder, hasUnsaved, Icon, type ListGroup, type ListItem, openDialogs, StatusMark } from "@/ui";

const RECENT = 5;
/** 再多就看不过来了，不如多打几个字 */
const MOST = 30;

const opened = createStore(false);
export const openSearch = () => opened.set(true);
const close = () => opened.set(false);

/** 把搜到的内容变成列表里的一项，选中后直接打开（顶-7）。 */
function useRows(workspace: Workspace) {
  const [{ placeOf, summaries }] = useState(() => ({ placeOf: createPlacer(workspace), summaries: summarizeWorkspace(workspace).cards }));
  const leadOf = ({ kind, target, card }: Hit) => {
    if (kind === "note") return <Icon name="note" />;
    if (kind === "stream") return <Icon name="flow" />;
    const status = kind === "task" ? placeOf("task", target.id)?.task?.status : summaries.get(card.id)?.status;
    return <StatusMark status={status ?? "empty"} />;
  };
  const subOf = ({ kind, card, owner }: Hit) => ({ card: "卡片", stream: `任务流 · ${card.title}`, task: `任务 · ${card.title}`, note: `“${owner}”的备注` })[kind];
  const itemOf = (hit: Hit): ListItem => ({
    id: `${hit.kind} ${hit.id}`,
    text: hit.text,
    sub: subOf(hit),
    lead: leadOf(hit),
    ...(hit.archived && { tail: <Chip>已归档</Chip> }),
    onChoose: () => openCard(hit.card.id, hit.kind === "card" ? null : hit.target),
  });
  const recent = (): ListGroup[] => {
    const items = recentCards(workspace, RECENT).map((card) => ({
      id: card.id,
      text: card.title,
      lead: <StatusMark status={summaries.get(card.id)?.status ?? "empty"} />,
      onChoose: () => openCard(card.id),
    }));
    return [{ title: "最近动过", items }];
  };
  return (query: string): ListGroup[] => {
    if (!query) return recent();
    const hits = search(workspace, query);
    const title = hits.length > MOST ? `找到 ${hits.length} 条，先列出 ${MOST} 条` : `找到 ${hits.length} 条`;
    return [{ title, items: hits.slice(0, MOST).map(itemOf) }];
  };
}

function SearchDialog({ workspace }: { workspace: Workspace }) {
  return <Finder title="搜索" search="搜索卡片、任务流、任务、备注" find={useRows(workspace)} onClose={close} />;
}

/** 搜索，在哪个页面都能用 Ctrl + K 打开（顶-6）。已经开着别的弹窗时不打开。内容还没读到时先记下，读到就打开。 */
export function SearchBox({ workspace }: { workspace: Workspace | null }) {
  const open = useStore(opened);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey || event.key.toLowerCase() !== "k") return;
      event.preventDefault();
      if (openDialogs.get().length === 0 && !hasUnsaved()) openSearch();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);
  return open && workspace && <SearchDialog workspace={workspace} />;
}
