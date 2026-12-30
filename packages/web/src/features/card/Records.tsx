import type { StatusEvent, Ymd } from "@sagnex/domain";
import { useTextDraft } from "@/data/text-drafts";
import { formatMoment, STATUS_TEXT } from "@/design";
import { DrawerFold, Hint, InlineText, RecordRow, StatusMark, TextField } from "@/ui";

const MAX_REASON = 140;

/** 一次变化的原因，可以之后补写、修改、清空（记录-2）。同一条在两处显示，草稿也是同一份。 */
function useReason(event: StatusEvent) {
  return useTextDraft({
    id: `event ${event.id} desc`,
    saved: event.desc,
    commandOf: (from, to) => ({ name: "set-status-reason", input: { eventId: event.id, from, to } }),
    done: "原因已保存",
  });
}

/** 最近一次变化的原因，就在状态下面。 */
export function ReasonField({ event, locked }: { event: StatusEvent; locked: boolean }) {
  const { onBlur, ...reason } = useReason(event);
  const placeholder = locked ? "没有写原因" : `为什么改成“${STATUS_TEXT[event.toStatus]}”？可以不写`;
  return <TextField {...reason} label="这次变化的原因" hideLabel onBlur={onBlur} onEnter={onBlur} readOnly={locked} maxLength={MAX_REASON} placeholder={placeholder} />;
}

function Record({ event, today, locked }: { event: StatusEvent; today: Ymd; locked: boolean }) {
  const reason = useReason(event);
  const when = `${formatMoment(event.occurredAt, today)}${event.batchId ? " · 一起暂停" : ""}`;
  return (
    <RecordRow lead={<StatusMark status={event.toStatus} plain />} title={STATUS_TEXT[event.toStatus]} when={when}>
      {(!locked || event.desc) && <InlineText {...reason} label="原因" readOnly={locked} maxLength={MAX_REASON} placeholder="补写原因" />}
    </RecordRow>
  );
}

/** 状态记录，默认收起。时间和状态不能改。 */
export function Records({ events, today, locked }: { events: readonly StatusEvent[]; today: Ymd; locked: boolean }) {
  return (
    <DrawerFold title="状态记录" count={events.length}>
      {events.length === 0 && <Hint>还没有变化</Hint>}
      {events.map((event) => (
        <Record key={event.id} event={event} today={today} locked={locked} />
      ))}
    </DrawerFold>
  );
}
