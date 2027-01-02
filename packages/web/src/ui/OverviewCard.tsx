import type { Priority } from "@sagnex/domain";
import type { ReactNode } from "react";
import type { WorkStatus } from "@/design";
import { Button } from "./Button";
import { Card, CardHead, Progress, ProgressBar } from "./Card";
import { Chip, PriorityChip, StatusChip, StatusMark, type TagInfo, TagRow } from "./Marks";
import { Icon, type IconName } from "./Icon";
import styles from "./OverviewCard.module.css";

export interface OverviewCardProps {
  title: string;
  about: string;
  status: WorkStatus;
  archived?: boolean;
  priority: Priority | null;
  tags: readonly TagInfo[];
  done: number;
  total: number;
  streams: number;
  links: number;
  /** 右下角的一句话：搜到的内容、逾期、临近或最近动过。搜到的内容可以点开 */
  news: { text: string; tone: "plain" | "danger" | "near" } | { text: string; tone: "hit"; icon: IconName; onOpen: () => void };
  menu?: ReactNode;
  /** 放在关系图的预览里：只有名称能点，点空白处是固定住 */
  preview?: boolean;
  onOpen: () => void;
  /** 还没有任务时，进度条的位置写什么、点了做什么（全部-12） */
  first?: { text: string; onChoose: () => void };
}

function News({ news }: Pick<OverviewCardProps, "news">) {
  if (news.tone !== "hit") {
    return (
      <span className={styles.news} data-tone={news.tone}>
        {news.text}
      </span>
    );
  }
  return (
    <button type="button" className={styles.hit} aria-label={`打开搜到的“${news.text}”`} onClick={news.onOpen}>
      <Icon name={news.icon} small />
      <span>{news.text}</span>
    </button>
  );
}

/** 全部页的卡片。 */
export function OverviewCard(props: OverviewCardProps) {
  const { title, about, status, archived = false, priority, tags, done, total, streams, links, news, menu, preview = false, first } = props;
  return (
    <Card status={status} archived={archived} lift={!preview}>
      <div className={styles.body}>
        <CardHead title={title} cover={!preview} onOpen={props.onOpen}>
          {archived ? <Chip>已归档</Chip> : <StatusChip status={status} />}
          {menu && <span className={styles.menu}>{menu}</span>}
        </CardHead>
        <p className={styles.about}>{about || "没有说明"}</p>
        <TagRow tags={tags}>{priority && priority !== "normal" && <PriorityChip priority={priority} />}</TagRow>
        <div className={styles.progress}>
          {total > 0 && (
            <>
              <ProgressBar done={done} total={total} />
              <Progress done={done} total={total} />
            </>
          )}
          {total === 0 && !archived && first && (
            <Button small icon="plus" onClick={first.onChoose}>
              {first.text}
            </Button>
          )}
        </div>
        <footer className={styles.foot}>
          <span>{streams} 条任务流</span>
          <span>{links} 个关联</span>
          <News news={news} />
        </footer>
      </div>
    </Card>
  );
}

export type GraphCardProps = Pick<OverviewCardProps, "title" | "status" | "archived" | "tags" | "done" | "total" | "onOpen"> & {
  /** 不符合筛选的：标签的位置写它的状态（关系图-6） */
  outside?: boolean;
};

/** 关系图里的小卡片。 */
export function GraphCard({ title, status, archived = false, tags, done, total, onOpen, outside = false }: GraphCardProps) {
  return (
    <Card status={status} archived={archived} lift>
      <div className={styles.small}>
        <CardHead title={title} cover onOpen={onOpen}>
          <StatusMark status={status} />
          <Progress done={done} total={total} />
        </CardHead>
        {outside ? <TagRow tags={[]}>{archived ? <Chip>已归档</Chip> : <StatusChip status={status} />}</TagRow> : <TagRow tags={tags} max={2} />}
      </div>
    </Card>
  );
}
