import { type CommandInput, DUE_DAYS, type SavedFilter } from "@sagnex/domain";
import { perform } from "@/data/perform";
import type { Loaded } from "@/data/workspace";
import { EmptyRow, IconButton, ItemRow, Segments, SettingGroup, SettingRow, Switch } from "@/ui";
import { NameInput } from "./NameInput";

const DAYS = DUE_DAYS.map((days) => ({ value: String(days), text: `${days} 天` }));
const MOTION = [
  { value: "system", text: "跟随电脑" },
  { value: "reduce", text: "始终减少" },
] as const;

const change = (input: CommandInput<"change-settings">) => void perform({ name: "change-settings", input }, "设置已保存");

function FilterRow({ id, name }: SavedFilter) {
  return (
    <ItemRow label={name}>
      <NameInput label="筛选名称" name={name} commandOf={(from, to) => ({ name: "rename-filter", input: { id, from, to } })} />
      <IconButton icon="trash" label="删除筛选" onClick={() => void perform({ name: "delete-filter", input: { id } }, "筛选已删除")} />
    </ItemRow>
  );
}

/** 设置-1、设置-4：只放不同电脑、不同习惯会有不同选择的。 */
export function PreferenceTab({ workspace: { savedFilters }, settings: { dueDays, motion, blur } }: Loaded) {
  return (
    <>
      <SettingGroup title="提醒">
        <SettingRow title="截止提醒看几天" about="“聚焦”右上角显示这几天内到期的任务">
          <Segments label="截止提醒看几天" value={String(dueDays)} options={DAYS} onChange={(value) => change({ dueDays: DUE_DAYS.find((days) => String(days) === value) })} />
        </SettingRow>
      </SettingGroup>
      <SettingGroup title="显示和动画">
        <SettingRow title="动画" about="减少后，不再有弹动、呼吸和流动，内容照样看得到">
          <Segments label="动画" value={motion} options={MOTION} onChange={(value) => change({ motion: value })} />
        </SettingRow>
        <SettingRow title="弹窗背景模糊" about="打开弹窗时，后面的页面变模糊。配置低的电脑可能卡顿">
          <Switch label="弹窗背景模糊" on={blur} onChange={(on) => change({ blur: on })} />
        </SettingRow>
      </SettingGroup>
      <SettingGroup title="保存的筛选">
        {savedFilters.map((row) => (
          <FilterRow key={row.id} {...row} />
        ))}
        {savedFilters.length === 0 && <EmptyRow>还没有。在“全部”里选好条件，点星星就能保存。</EmptyRow>}
      </SettingGroup>
    </>
  );
}
