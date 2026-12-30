import { byName, DUE_FILTERS, type Filter, PRIORITIES, type Tag, type Workspace } from "@sagnex/domain";
import { setFilter } from "@/data/overview";
import { PRIORITY_TEXT, STATUS_TEXT } from "@/design";
import { ColorDot, type FindChip, Icon, type ListGroup, type ListItem, StatusMark } from "@/ui";

const DUE_TEXT = { overdue: "有逾期的", soon: "快到期的", none: "没有截止日期" };
const STATUS_ORDER = ["in_progress", "paused", "todo", "done", "empty"] as const;
/** 选了这么多种状态以上，合成一个小块，免得占满搜索框 */
const MANY_STATUSES = 3;

const toggled = <T,>(all: readonly T[], value: T): T[] => (all.includes(value) ? all.filter((other) => other !== value) : [...all, value]);

/** 筛选列表里的全部条件（全部-3），可以连着选。 */
export function filterGroups(filter: Filter, tags: readonly Tag[]): ListGroup[] {
  const { statuses, priorities, tagIds, due, archived } = filter;
  const tagItem = ({ id, name, color }: Tag): ListItem => ({
    id,
    text: name,
    lead: <ColorDot color={color} />,
    selected: tagIds.includes(id),
    onChoose: () => setFilter({ tagIds: toggled(tagIds, id) }),
  });
  return [
    {
      title: "状态",
      items: STATUS_ORDER.map((status) => ({
        id: status,
        text: STATUS_TEXT[status],
        lead: <StatusMark status={status} plain />,
        selected: statuses.includes(status),
        onChoose: () => setFilter({ statuses: toggled(statuses, status) }),
      })),
    },
    {
      title: "截止日期",
      items: DUE_FILTERS.map((value) => ({
        id: value,
        text: DUE_TEXT[value],
        icon: "calendar",
        selected: due === value,
        onChoose: () => setFilter({ due: due === value ? null : value }),
      })),
    },
    {
      title: "优先级",
      items: PRIORITIES.map((value) => ({
        id: value,
        text: PRIORITY_TEXT[value],
        icon: "flag",
        selected: priorities.includes(value),
        onChoose: () => setFilter({ priorities: toggled(priorities, value) }),
      })),
    },
    { title: "标签", items: tags.toSorted(byName).map(tagItem) },
    {
      items: [{ id: "archived", text: "看已归档的", lead: <Icon name="archive" />, selected: archived, onChoose: () => setFilter({ archived: !archived }) }],
    },
  ];
}

/** 搜索框里的小块（全部-4）。用到的标签已经删除时，照实写出来，不悄悄放宽条件。 */
export function filterChips({ statuses, priorities, tagIds, due, archived }: Filter, tags: Workspace["tags"]): FindChip[] {
  const nameOf = (id: string) => tags.find((tag) => tag.id === id)?.name ?? "已删除的标签";
  const many = { id: "statuses", text: `${statuses.length} 种状态`, onRemove: () => setFilter({ statuses: [] }) };
  const each = statuses.map((value) => ({ id: value, text: STATUS_TEXT[value], onRemove: () => setFilter({ statuses: toggled(statuses, value) }) }));
  return [
    ...(archived ? [{ id: "archived", text: "已归档", onRemove: () => setFilter({ archived: false }) }] : []),
    ...(statuses.length >= MANY_STATUSES ? [many] : each),
    ...priorities.map((value) => ({ id: value, text: PRIORITY_TEXT[value], onRemove: () => setFilter({ priorities: toggled(priorities, value) }) })),
    ...tagIds.map((id) => ({ id, text: nameOf(id), onRemove: () => setFilter({ tagIds: toggled(tagIds, id) }) })),
    ...(due ? [{ id: due, text: DUE_TEXT[due], onRemove: () => setFilter({ due: null }) }] : []),
  ];
}
