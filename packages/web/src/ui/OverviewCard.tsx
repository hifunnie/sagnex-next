import type { Priority } from "@sagnex/domain";
import type { ReactNode } from "react";
import type { WorkStatus } from "@/design";
import { Button } from "./Button";
import { Card, CardHead, Progress, ProgressBar } from "./Card";
import { Chip, PriorityChip, StatusChip, StatusMark, type TagInfo, TagRow } from "./Marks";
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
  /** 右下角的一句话：逾期、临近或最近动过 */
  news: { text: string; tone: "plain" | "danger" | "near" };
  menu: ReactNode;
  onOpen: () => void;
  onAddTask: () => void;
}

/** 全部页的卡片。 */
export function OverviewCard(props: OverviewCardProps) {
  const { title, about, status, archived = false, priority, tags, done, total, streams, links, news, menu } = props;
  return (
    <Card status={status} archived={archived} lift>
      <div className={styles.body}>
        <CardHead title={title} cover onOpen={props.onOpen}>
          {archived ? <Chip>已归档</Chip> : <StatusChip status={status} />}
          <span className={styles.menu}>{menu}</span>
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
          {total === 0 && !archived && (
            <Button small icon="plus" onClick={props.onAddTask}>
              添加第一个任务
            </Button>
          )}
        </div>
        <footer className={styles.foot}>
          <span>{streams} 条任务流</span>
          <span>{links} 个关联</span>
          <span className={styles.news} data-tone={news.tone}>
            {news.text}
          </span>
        </footer>
      </div>
    </Card>
  );
}

export type GraphCardProps = Pick<OverviewCardProps, "title" | "status" | "archived" | "tags" | "done" | "total" | "onOpen">;

/** 关系图里的小卡片。 */
export function GraphCard({ title, status, archived = false, tags, done, total, onOpen }: GraphCardProps) {
  return (
    <Card status={status} archived={archived} lift>
      <div className={styles.small}>
        <CardHead title={title} cover onOpen={onOpen}>
          <StatusMark status={status} />
          <Progress done={done} total={total} />
        </CardHead>
        <TagRow tags={tags} max={2} />
      </div>
    </Card>
  );
}
