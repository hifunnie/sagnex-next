import type { StatusEvent, Ymd } from "@sagnex/domain";
import { formatMoment, STATUS_TEXT } from "@/design";
import { DrawerFold, Hint, RecordRow, StatusMark } from "@/ui";

/** 状态记录，默认收起。只能看：原因是切换状态时写下的，之后不能改（记录-2）。 */
export function Records({ events, today }: { events: readonly StatusEvent[]; today: Ymd }) {
  return (
    <DrawerFold title="状态记录" count={events.length}>
      {events.length === 0 && <Hint>还没有变化</Hint>}
      {events.map(({ id, toStatus, occurredAt, batchId, desc }) => (
        <RecordRow
          key={id}
          lead={<StatusMark status={toStatus} plain />}
          title={STATUS_TEXT[toStatus]}
          when={`${formatMoment(occurredAt, today)}${batchId ? " · 一起暂停" : ""}`}
        >
          {desc && <p>{desc}</p>}
        </RecordRow>
      ))}
    </DrawerFold>
  );
}
