import type { PastNews, Ymd } from "@sagnex/domain";
import { useMemo } from "react";
import { formatDay } from "@/design";
import { Caption, NewsList, type NewsLine } from "@/ui";

const VERBS = { done: "完成", in_progress: "开始", paused: "暂停", todo: "改回待开始" } as const;

const lineOf = ({ id, day, place, status, text }: PastNews, today: Ymd): NewsLine => ({
  id,
  day: formatDay(day, today),
  verb: status ? VERBS[status] : "备注",
  status,
  title: place.task?.title ?? place.stream?.title ?? place.card.title,
  text,
});

export interface NewsRollProps {
  news: readonly PastNews[];
  /** 说到第几件。-1 是还没有事发生 */
  current: number;
  today: Ymd;
  onOpen: () => void;
  onChoose: (index: number, panel: Element | null) => void;
}

/** 过去-8、过去-11：时间条上方的字幕，点开是全部记录。 */
export function NewsRoll({ news, current, today, onOpen, onChoose }: NewsRollProps) {
  const lines = useMemo(() => news.map((row) => lineOf(row, today)), [news, today]);
  if (current < 0) return null;
  return (
    <Caption lines={lines.slice(0, current + 1)} onOpen={onOpen}>
      <NewsList lines={lines} current={current} onChoose={onChoose} />
    </Caption>
  );
}
