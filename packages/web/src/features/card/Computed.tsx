import type { Summary } from "@sagnex/domain";
import { Chip, Hint, Inline, PriorityChip, StatusChip } from "@/ui";

/** 抽屉-7：卡片和任务流的状态、进度只能看。 */
export function Computed({ summary: { status, done, total, priority } }: { summary: Summary }) {
  return (
    <>
      <Inline>
        <StatusChip status={status} />
        {total > 0 && (
          <Chip>
            {done}/{total} 完成
          </Chip>
        )}
        {priority && priority !== "normal" && <PriorityChip priority={priority} />}
      </Inline>
      <Hint>由任务算出来，不能直接改</Hint>
    </>
  );
}
