import type { Workspace } from "@sagnex/domain";
import { useState } from "react";
import { type MainPage, openPage } from "@/data/route";
import { openSearch } from "@/features/search/SearchBox";
import { CreateCardDialog } from "@/features/shared/CreateCardDialog";
import { BarSpace, Brand, Button, IconButton, Nav, SearchButton, showToast, TopBar } from "@/ui";

const PAGES: readonly { value: MainPage; text: string }[] = [
  { value: "focus", text: "聚焦" },
  { value: "all", text: "全部" },
  { value: "past", text: "过去" },
];

/** 顶-1：左边三个主页面，右边搜索、设置、新建。在这三页里“新建”的是卡片（顶-3）。 */
export function MainBar({ page, workspace }: { page: MainPage; workspace: Workspace | null }) {
  const [creating, setCreating] = useState(false);
  return (
    <TopBar>
      <Brand />
      <Nav value={page} options={PAGES} onChange={(value) => openPage({ page: value })} />
      <BarSpace />
      <SearchButton onClick={openSearch} />
      <IconButton icon="settings" label="设置" onClick={() => showToast("设置在第 7 阶段做")} />
      <Button kind="primary" icon="plus" collapse disabled={!workspace} onClick={() => setCreating(true)}>
        新建
      </Button>
      {creating && workspace && <CreateCardDialog workspace={workspace} onClose={() => setCreating(false)} />}
    </TopBar>
  );
}
