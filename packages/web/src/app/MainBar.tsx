import { type MainPage, openPage } from "@/data/route";
import { BarSpace, Brand, Button, IconButton, Nav, SearchButton, showToast, TopBar } from "@/ui";

const PAGES: readonly { value: MainPage; text: string }[] = [
  { value: "focus", text: "聚焦" },
  { value: "all", text: "全部" },
  { value: "past", text: "过去" },
];

/** 顶-1：左边三个主页面，右边搜索、设置、新建。 */
export function MainBar({ page }: { page: MainPage }) {
  return (
    <TopBar>
      <Brand />
      <Nav value={page} options={PAGES} onChange={(value) => openPage({ page: value })} />
      <BarSpace />
      <SearchButton onClick={() => showToast("搜索在第 5 阶段做")} />
      <IconButton icon="settings" label="设置" onClick={() => showToast("设置在第 7 阶段做")} />
      <Button kind="primary" icon="plus" collapse onClick={() => showToast("新建卡片在第 4 阶段做")}>
        新建
      </Button>
    </TopBar>
  );
}
