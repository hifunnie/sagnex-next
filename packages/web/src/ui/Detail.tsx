import { type ReactNode, useEffect, useRef } from "react";
import styles from "./Detail.module.css";
import { Icon } from "./Icon";
import type { TriggerProps } from "./Popover";

/** 详情最上方：名称、说明和一行概况（详情-1）。 */
export function Hero({ title, about, edit, children }: { title: string; about: string | null; edit?: ReactNode; children: ReactNode }) {
  return (
    <header className={styles.hero}>
      <div className={styles.title}>
        <h1>{title}</h1>
        {edit}
      </div>
      {about && <p>{about}</p>}
      <div className={styles.facts}>{children}</div>
    </header>
  );
}

/** 一条任务流占的一段。选中时滚动到看得见的地方。 */
export function Lane({ label, selected, jump = 0, children }: { label: string; selected: boolean; /** 第几次从别处跳过来，这时放到画面中间（抽屉-13） */ jump?: number; children: ReactNode }) {
  const root = useRef<HTMLElement>(null);
  useEffect(() => {
    if (selected) root.current?.scrollIntoView({ block: jump > 0 ? "center" : "nearest" });
  }, [selected, jump]);
  return (
    <section ref={root} className={styles.lane} aria-label={label}>
      {children}
    </section>
  );
}

/** 用细线隔开下面的一组。 */
export function Divider({ title, count }: { title: string; count: number }) {
  return (
    <h2 className={styles.divider}>
      {title} {count}
    </h2>
  );
}

/** 一整行的说明，例如“只能看，不能改”。 */
export function Banner({ children }: { children: ReactNode }) {
  return (
    <p className={styles.banner}>
      <Icon name="archive" />
      {children}
    </p>
  );
}

/** 虚线框，点一下添加第一个任务（补-6）。 */
export function EmptySlot({ children, onClick }: { children: string; onClick: () => void }) {
  return (
    <button type="button" className={styles.slot} onClick={onClick}>
      <Icon name="plus" />
      {children}
    </button>
  );
}

/** 任务流节点的“+”：点一下新建任务，一直显示，所以用浅的（详情-19）。也能拖出线来。 */
export function AddButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className={styles.plus} data-quiet aria-label="新建任务" data-tip="新建任务；按住拖到别的任务或任务流上，可以连接" data-link-grip onClick={onClick}>
      <Icon name="plus" />
    </button>
  );
}

/** 任务右边的“+”，鼠标经过任务或用键盘走到时出现，触屏上一直在（详情-10、部署-21）。放在 LinkArea 里时能拖出线来。 */
export function PlusButton(props: TriggerProps) {
  return (
    <button {...props} type="button" className={styles.plus} aria-label="接着做什么" data-tip="按住拖到别的任务或任务流上，可以连接" data-link-grip>
      <Icon name="plus" />
    </button>
  );
}
