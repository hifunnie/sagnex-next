import type { CardDetail, Workspace } from "@sagnex/domain";
import { perform } from "@/data/perform";
import { goBack } from "@/data/route";
import { BarSpace, Button, TopBar } from "@/ui";
import { CardMenu } from "../shared/CardMenu";

export interface CardToggle {
  on: boolean;
  count: number;
  onToggle: () => void;
}

export interface CardBarProps {
  workspace: Workspace;
  detail: CardDetail;
  /** 和流里的“✓ 数字”是同一个开关（详情-6） */
  done: CardToggle;
  archived: CardToggle;
  onNewStream: () => void;
}

export const BackButton = () => (
  <Button kind="quiet" icon="back" collapse onClick={goBack}>
    返回
  </Button>
);

/** 顶-2：进入卡片详情后的顶栏。 */
export function CardBar({ workspace, detail: { card }, done, archived, onNewStream }: CardBarProps) {
  const restore = () => void perform({ name: "set-archived", input: { type: "card", id: card.id, archived: false } }, "卡片已恢复");
  return (
    <TopBar>
      <BackButton />
      <BarSpace />
      {done.count > 0 && (
        <Button icon="check" collapse on={done.on} onClick={done.onToggle}>
          显示已完成 {done.count}
        </Button>
      )}
      {archived.count > 0 && (
        <Button icon="archive" collapse on={archived.on} onClick={archived.onToggle}>
          已归档的流 {archived.count}
        </Button>
      )}
      {card.archivedAt ? (
        <Button kind="primary" icon="undo" onClick={restore}>
          恢复这张卡片
        </Button>
      ) : (
        <>
          <Button kind="primary" icon="plus" collapse onClick={onNewStream}>
            新建任务流
          </Button>
          <CardMenu inside workspace={workspace} card={card} onRemoved={goBack} />
        </>
      )}
    </TopBar>
  );
}
