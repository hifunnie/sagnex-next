import { type Filter, filterName, NO_FILTER, PRESETS, sameFilter, type Sort, type Workspace } from "@sagnex/domain";
import { useState } from "react";
import { setFilter, setOverview, useOverview } from "@/data/overview";
import { perform } from "@/data/perform";
import { Button, FindBar, FindBox, IconButton, type ListItem, ListPopover, PickButton, Picker, Segments, TextField } from "@/ui";
import { FormDialog } from "../shared/FormDialog";
import { filterChips, filterGroups } from "./filter-options";

const SORT_OPTIONS: readonly { value: Sort; text: string }[] = [
  { value: "priority", text: "按优先级" },
  { value: "active", text: "按最近动过" },
  { value: "due", text: "按最早的截止" },
  { value: "created", text: "按新建时间" },
];
const VIEWS = [
  { value: "cards", text: "卡片" },
  { value: "graph", text: "关系图" },
] as const;

export const clearFilter = () => setOverview({ filter: NO_FILTER });

/** 保存这组条件，之后可以在“看哪些卡片”里直接选。搜索的文字不保存。 */
function SaveDialog({ filter, onClose }: { filter: Filter; onClose: () => void }) {
  const [id] = useState(() => crypto.randomUUID());
  const [name, setName] = useState("");
  const submit = () => perform({ name: "save-filter", input: { id, name: name.trim(), filter: { ...filter, keyword: "" } } }, "筛选已保存", onClose);
  return (
    <FormDialog title="保存这组筛选" action="保存" ready={name.trim() !== ""} onSubmit={submit} onClose={onClose}>
      <TextField label="名称" value={name} onChange={setName} placeholder="例如：学习类，未完成" />
    </FormDialog>
  );
}

/** 看哪些卡片：现成的几种，加上自己保存的（全部-2）。换的时候保留搜索的文字。 */
function PresetPicker({ filter, saved }: { filter: Filter; saved: Workspace["savedFilters"] }) {
  const itemOf = (row: { id: string; name: string; filter: Filter }): ListItem => ({
    id: row.id,
    text: row.name,
    selected: sameFilter(row.filter, filter),
    onChoose: () => setFilter({ ...row.filter, keyword: filter.keyword }),
  });
  const groups = [{ items: PRESETS.map((row) => itemOf({ ...row, id: row.name })) }, { title: "我保存的", items: saved.map(itemOf) }];
  return (
    <ListPopover
      title="看哪些卡片"
      groups={groups}
      trigger={(props) => (
        <PickButton {...props} label="看哪些卡片">
          {filterName(filter, saved) ?? "自选条件"}
        </PickButton>
      )}
    />
  );
}

/** 全部-1：看哪些卡片、搜索框、筛选、排序、卡片和关系图切换，放在一行。 */
export function FilterRow({ workspace: { tags, savedFilters } }: { workspace: Workspace }) {
  const { filter, sort, view } = useOverview();
  const [saving, setSaving] = useState(false);
  // 现成的几种看名称就明白，不用再列成小块；自己保存的仍列出来。
  const preset = filterName(filter, []) !== null;
  const unsaved = filterName(filter, savedFilters) === null;
  return (
    <FindBar label="查找卡片">
      <PresetPicker filter={filter} saved={savedFilters} />
      <FindBox label="搜索卡片、任务或备注" value={filter.keyword} onChange={(keyword) => setFilter({ keyword })} chips={preset ? [] : filterChips(filter, tags)}>
        {unsaved && <IconButton icon="star" label="保存这组筛选" onClick={() => setSaving(true)} />}
        {(!preset || filter.keyword) && <IconButton icon="close" label="清空" onClick={clearFilter} />}
        <ListPopover
          title="筛选，可以选多个"
          side="end"
          multiple
          search="搜索条件"
          groups={filterGroups(filter, tags)}
          trigger={(props) => (
            <Button {...props} small icon="filter">
              筛选
            </Button>
          )}
        />
      </FindBox>
      <Picker label="排序" icon="sort" value={sort} options={SORT_OPTIONS} onChange={(value) => setOverview({ sort: value })} />
      <Segments label="显示方式" value={view} options={VIEWS} onChange={(value) => setOverview({ view: value })} />
      {saving && <SaveDialog filter={filter} onClose={() => setSaving(false)} />}
    </FindBar>
  );
}
