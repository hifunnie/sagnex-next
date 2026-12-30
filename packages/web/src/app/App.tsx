import { lazy, Suspense, useEffect } from "react";
import { useRoute } from "@/data/route";
import { connect, type Loaded, useWorkspaceState } from "@/data/workspace";
import { setBlur, setCalm } from "@/design";
import { AllPage } from "@/features/all/AllPage";
import { CardPage } from "@/features/card/CardPage";
import { FocusPage } from "@/features/focus/FocusPage";
import { PastPage } from "@/features/past/PastPage";
import { SearchBox } from "@/features/search/SearchBox";
import { Blank, Overlays, Page } from "@/ui";
import { MainBar } from "./MainBar";
import { useConnectionMessage, useUndoKey } from "./use-messages";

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

function Program() {
  const { data } = useWorkspaceState();
  useEffect(connect, []);
  useConnectionMessage();
  useUndoKey();
  const motion = data?.settings.motion;
  useEffect(() => setCalm(motion === "reduce"), [motion]);
  const blur = data?.settings.blur ?? false;
  useEffect(() => setBlur(blur), [blur]);
  return (
    <>
      <Current data={data} />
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
