import { type DueTask, dueTasks, type DueState, type Workspace, type Ymd } from "@sagnex/domain";
import { perform } from "@/data/perform";
import { openCard } from "@/data/route";
import { Chip, DaysPicker, DueChip, ListPopover, type ListGroup, PickButton, StatusMark } from "@/ui";

const GROUPS: readonly { state: DueState; title: string }[] = [
  { state: "overdue", title: "已逾期" },
  { state: "soon", title: "三天内" },
  { state: "later", title: "之后" },
];

const itemOf = ({ task, card, due }: DueTask, today: Ymd) => ({
  id: task.id,
  text: task.title,
  sub: card.title,
  lead: <StatusMark status={task.status} />,
  tail: <DueChip due={due} today={today} />,
  onChoose: () => openCard(card.id, { type: "task", id: task.id }),
});

/** 右上角的“快到期”：左边改天数，右边点开只列任务（聚焦-13、聚焦-14、聚焦-17、聚焦-18）。 */
export function DueButton({ workspace, today, days }: { workspace: Workspace; today: Ymd; days: number }) {
  const due = dueTasks(workspace, today, days);
  const late = due.filter(({ state }) => state === "overdue").length;
  const groups: ListGroup[] = GROUPS.map(({ state, title }) => ({
    title,
    items: due.filter((row) => row.state === state).map((row) => itemOf(row, today)),
  }));
  const text = due.length > 0 ? `快到期 ${due.length}` : "近期没有截止";
  const change = (dueDays: number) => void perform({ name: "change-settings", input: { dueDays } }, `改成看 ${dueDays} 天内到期的`);
  return (
    // 日期早的在前，第一个就是最急的。
    <DaysPicker days={days} urgent={due[0]?.state ?? "none"} onChange={change}>
      <ListPopover
        title="快到期的任务"
        side="end"
        groups={groups}
        empty="近期没有要到期的任务"
        trigger={(props) => (
          <PickButton {...props} joined label={late > 0 ? `${text}，逾期 ${late}` : text} extra={late > 0 && <Chip tone="danger">逾期 {late}</Chip>}>
            {text}
          </PickButton>
        )}
      />
    </DaysPicker>
  );
}
