import { useState } from "react";
import { type MainPage, openPage } from "@/data/route";
import { useServices } from "@/data/services";
import type { Loaded } from "@/data/workspace";
import { openSearch } from "@/features/search/SearchBox";
import { SettingsDialog } from "@/features/settings/SettingsDialog";
import { CreateCardDialog } from "@/features/shared/CreateCardDialog";
import { BarSpace, Brand, Button, IconButton, Nav, SearchButton, TopBar } from "@/ui";

const PAGES: readonly { value: MainPage; text: string }[] = [
  { value: "focus", text: "聚焦" },
  { value: "all", text: "全部" },
  { value: "past", text: "过去" },
];

/** 顶-1：左边三个主页面，右边搜索、设置、新建。在这三页里“新建”的是卡片（顶-3）。 */
export function MainBar({ page, data }: { page: MainPage; data: Loaded | null }) {
  const [creating, setCreating] = useState(false);
  const [setting, setSetting] = useState(false);
  // 设置-7：备份一直不成功时，设置按钮上有小红点，点开直接到“备份”。
  const attention = useServices()?.attention ?? false;
  return (
    <TopBar>
      <Brand />
      <Nav value={page} options={PAGES} onChange={(value) => openPage({ page: value })} />
      <BarSpace />
      <SearchButton onClick={openSearch} />
      <IconButton icon="settings" label={attention ? "设置，备份需要看一下" : "设置"} marked={attention} disabled={!data} onClick={() => setSetting(true)} />
      <Button kind="primary" icon="plus" collapse disabled={!data} onClick={() => setCreating(true)}>
        新建
      </Button>
      {creating && data && <CreateCardDialog workspace={data.workspace} onClose={() => setCreating(false)} />}
      {setting && data && <SettingsDialog data={data} first={attention ? "backup" : "preference"} onClose={() => setSetting(false)} />}
    </TopBar>
  );
}
