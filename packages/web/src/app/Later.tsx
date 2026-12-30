import { placeOf, titleOf, type Workspace } from "@sagnex/domain";
import { goBack, type Route } from "@/data/route";
import { BarSpace, Blank, Button, Page, TopBar } from "@/ui";

/** 还没做的页面，先说明在哪个阶段做。做好一个就拿掉一个。 */
const STAGE = { all: ["全部", 5], past: ["过去", 6] } as const;

export function LaterPage({ page }: { page: keyof typeof STAGE }) {
  const [name, stage] = STAGE[page];
  return (
    <Page>
      <Blank title={`“${name}”还没有做`} about={`它排在第 ${stage} 阶段。`} />
    </Page>
  );
}

export function LaterCard({ workspace, route }: { workspace: Workspace; route: Extract<Route, { page: "card" }> }) {
  const { type, id } = route.open ?? { type: "card", id: route.cardId };
  const place = placeOf(workspace, type, id);
  return (
    <>
      <TopBar>
        <Button kind="quiet" icon="back" onClick={goBack}>
          返回
        </Button>
        <BarSpace />
      </TopBar>
      <Page>
        <Blank title={place ? titleOf(place) : "这项内容已经不在了"} about="卡片详情排在第 4 阶段，现在只能打开到这里。" />
      </Page>
    </>
  );
}
