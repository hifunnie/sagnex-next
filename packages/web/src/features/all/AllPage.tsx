import { buildOverview, type Filter, filterName, type Workspace } from "@sagnex/domain";
import { useMemo } from "react";
import { useOverview } from "@/data/overview";
import { useToday } from "@/data/use-today";
import type { Loaded } from "@/data/workspace";
import { Blank, Button, CardGrid, FindCount, Page } from "@/ui";
import { CardItem } from "./CardItem";
import { clearFilter, FilterRow } from "./FilterRow";
import { GraphView } from "./GraphView";

/** 全部-7：说明为什么没有，并且能一下清空条件。 */
function Nothing({ filter, workspace }: { filter: Filter; workspace: Workspace }) {
  if (workspace.cards.length === 0) return <Blank title="还没有卡片" about="点右上角的“新建”，写下第一件想做的事" />;
  const keyword = filter.keyword.trim();
  const name = filterName(filter, workspace.savedFilters);
  const where = name ? `现在看的是“${name}”` : "现在用的是自选条件";
  return (
    <Blank title={keyword ? `没有找到“${keyword}”` : "没有符合条件的卡片"} about={`${where}。换个条件，或清空筛选`}>
      <Button onClick={clearFilter}>清空筛选</Button>
    </Blank>
  );
}

/** “全部”页：找到任何一张卡片，或者看卡片之间的关系。 */
export function AllPage({ workspace, settings: { dueDays } }: Loaded) {
  const today = useToday();
  const { filter, sort, view } = useOverview();
  const views = useMemo(() => buildOverview(workspace, filter, sort, { today, dueDays }), [workspace, filter, sort, today, dueDays]);
  return (
    <Page>
      <FilterRow workspace={workspace} />
      {views.length === 0 && <Nothing filter={filter} workspace={workspace} />}
      {views.length > 0 && view === "graph" && <GraphView workspace={workspace} views={views} today={today} />}
      {views.length > 0 && view === "cards" && (
        <>
          <FindCount>共 {views.length} 张卡片</FindCount>
          <CardGrid>
            {views.map((row) => (
              <CardItem key={row.card.id} workspace={workspace} view={row} />
            ))}
          </CardGrid>
        </>
      )}
    </Page>
  );
}
