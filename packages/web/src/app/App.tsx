import { lazy, Suspense, useEffect } from "react";
import { connect } from "@/data/live";
import { addressOf, useRoute } from "@/data/route";
import { type Loaded, useWorkspaceState } from "@/data/workspace";
import { setBlur, setCalm } from "@/design";
import { AllPage } from "@/features/all/AllPage";
import { CardPage } from "@/features/card/CardPage";
import { FocusPage } from "@/features/focus/FocusPage";
import { PastPage } from "@/features/past/PastPage";
import { SearchBox } from "@/features/search/SearchBox";
import { Blank, Button, Overlays, Page } from "@/ui";
import { Crash } from "./Crash";
import { MainBar } from "./MainBar";
import { useConnectionMessage, useLatestPage, useUndoKey } from "./use-messages";

const Gallery = lazy(() => import("@/gallery/Gallery"));

const MAIN_PAGES = { focus: FocusPage, all: AllPage, past: PastPage };

function Current({ data }: { data: Loaded | null }) {
  const route = useRoute();
  if (route.page === "gallery") return null;
  if (route.page === "card") return data && <CardPage key={route.cardId} workspace={data.workspace} route={route} />;
  const Main = MAIN_PAGES[route.page];
  return (
    <>
      <MainBar page={route.page} data={data} />
      {data ? (
        <Main {...data} />
      ) : (
        <Page>
          <Blank title="正在读取" about="马上就好" />
        </Page>
      )}
    </>
  );
}

const PAGE_NAMES = { focus: null, all: "全部", past: "过去", gallery: "样式总览" };

/** 补-11：浏览器标签上写明是哪一页、哪张卡片。 */
function Title({ data }: { data: Loaded | null }) {
  const route = useRoute();
  const name = route.page === "card" ? data?.workspace.cards.find((card) => card.id === route.cardId)?.title : PAGE_NAMES[route.page];
  return <title>{name ? `${name} · Sagnex` : "Sagnex"}</title>;
}

/** 部署-7：不能进来时，只说明原因和怎么办。 */
const Refused = ({ reason }: { reason: string }) => (
  <Page>
    <Blank title="打不开 Sagnex" about={reason}>
      <Button kind="primary" onClick={() => window.location.reload()}>
        重新打开
      </Button>
    </Blank>
  </Page>
);

function Program() {
  const { data, refused } = useWorkspaceState();
  useEffect(connect, []);
  useConnectionMessage();
  useLatestPage();
  const place = addressOf(useRoute());
  useUndoKey();
  const motion = data?.settings.motion;
  useEffect(() => setCalm(motion === "reduce"), [motion]);
  const blur = data?.settings.blur ?? false;
  useEffect(() => setBlur(blur), [blur]);
  if (refused !== null) return <Refused reason={refused} />;
  return (
    <>
      <Title data={data} />
      <Crash place={place}>
        <Current data={data} />
      </Crash>
      <SearchBox workspace={data?.workspace ?? null} />
    </>
  );
}

/** 程序的最外层。样式总览只有示例，不读取数据。 */
export function App() {
  const { page } = useRoute();
  return (
    <>
      {page === "gallery" ? (
        <Suspense>
          <Gallery />
        </Suspense>
      ) : (
        <Program />
      )}
      <Overlays />
    </>
  );
}
