import { buildFocus, type FocusCardView } from "@sagnex/domain";
import { useMemo, useState } from "react";
import { openPage } from "@/data/route";
import { useToday } from "@/data/use-today";
import type { Loaded } from "@/data/workspace";
import { Blank, Button, CardGrid, Page, SectionHead } from "@/ui";
import { CreateCardDialog } from "../shared/CreateCardDialog";
import { RestoreButton } from "../shared/RestoreBackup";
import { DueButton } from "./DueButton";
import { FocusCardItem } from "./FocusCardItem";
import { useHeldOrder } from "./hold";

/** 补-5：一张卡片都没有，多半是刚开始用，或者换了电脑。 */
function FirstUse({ workspace }: Pick<Loaded, "workspace">) {
  const [creating, setCreating] = useState(false);
  return (
    <Page>
      <Blank mark title="从第一件事开始" about="一张卡片是一件事或一个主题，里面放要做的任务。正在做的会出现在这一页">
        <Button kind="primary" icon="plus" onClick={() => setCreating(true)}>
          新建第一张卡片
        </Button>
        <RestoreButton>从备份恢复</RestoreButton>
      </Blank>
      {creating && <CreateCardDialog workspace={workspace} onClose={() => setCreating(false)} />}
    </Page>
  );
}

/** 聚焦页：正在做什么，停着什么。只看状态，不改状态（聚焦-12）。 */
export function FocusPage(data: Loaded) {
  return data.workspace.cards.length > 0 ? <Focus {...data} /> : <FirstUse {...data} />;
}

function Focus({ workspace, settings }: Loaded) {
  const today = useToday();
  const view = useMemo(() => buildFocus(workspace), [workspace]);
  const active = useHeldOrder(view.active);
  const paused = useHeldOrder(view.paused);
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
