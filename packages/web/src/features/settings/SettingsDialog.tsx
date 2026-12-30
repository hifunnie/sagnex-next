import { useState } from "react";
import type { Loaded } from "@/data/workspace";
import { TabDialog } from "@/ui";
import { BackupTab } from "./BackupTab";
import { PreferenceTab } from "./PreferenceTab";
import { TagsTab } from "./TagsTab";

const TABS = [
  { value: "preference", text: "偏好", icon: "filter" },
  { value: "tags", text: "标签", icon: "tag" },
  { value: "backup", text: "备份", icon: "data" },
] as const;
const CONTENT = { preference: PreferenceTab, tags: TagsTab, backup: BackupTab };

type Tab = keyof typeof CONTENT;

/** 设置。改了立即生效，没有保存按钮。first 是先打开哪一页。 */
export function SettingsDialog({ data, first, onClose }: { data: Loaded; first: Tab; onClose: () => void }) {
  const [tab, setTab] = useState<Tab>(first);
  const Content = CONTENT[tab];
  return (
    <TabDialog title="设置" tabs={TABS} value={tab} onChange={setTab} onClose={onClose}>
      <Content {...data} />
    </TabDialog>
  );
}
