import { buildFocus, type FocusCardView } from "@sagnex/domain";
import { useMemo } from "react";
import { openPage } from "@/data/route";
import { useToday } from "@/data/use-today";
import type { Loaded } from "@/data/workspace";
import { Blank, Button, CardGrid, Page, SectionHead } from "@/ui";
import { DueButton } from "./DueButton";
import { FocusCardItem } from "./FocusCardItem";

/** 聚焦页：正在做什么，停着什么。只看状态，不改状态（聚焦-12）。 */
export function FocusPage({ workspace, settings }: Loaded) {
  const today = useToday();
  const { active, paused } = useMemo(() => buildFocus(workspace), [workspace]);
  const grid = (views: readonly FocusCardView[]) => (
    <CardGrid>
      {views.map((view) => (
        <FocusCardItem key={view.card.id} view={view} workspace={workspace} today={today} />
      ))}
    </CardGrid>
  );
  return (
    <Page>
      <section aria-label="正在进行">
        <SectionHead title="正在进行" status="in_progress" count={active.length}>
          <DueButton workspace={workspace} today={today} days={settings.dueDays} />
        </SectionHead>
        {active.length > 0 ? (
          grid(active)
        ) : (
          <Blank title="现在没有正在做的事" about="从“全部”里挑一件开始">
            <Button kind="primary" onClick={() => openPage({ page: "all" })}>
              去“全部”
            </Button>
          </Blank>
        )}
      </section>
      {paused.length > 0 && (
        <section aria-label="已暂停">
          <SectionHead title="已暂停" status="paused" count={paused.length} />
          {grid(paused)}
        </section>
      )}
    </Page>
  );
}
