import { type KeyboardEvent, type ReactNode, useState } from "react";
import { Icon, type IconName } from "./Icon";
import { isComposing, moveFocus } from "./keys";
import styles from "./List.module.css";
import { Popover, type PopoverProps } from "./Popover";

export interface ListItem {
  id: string;
  text: string;
  /** 第二行小字 */
  sub?: string;
  icon?: IconName;
  /** 代替图标，例如状态符号、颜色圆点 */
  lead?: ReactNode;
  /** 右侧的提示，例如数量 */
  hint?: string;
  /** 右侧放别的内容，例如截止日期 */
  tail?: ReactNode;
  /** 可以选中的才传 */
  selected?: boolean;
  danger?: boolean;
  /** 不能用的原因。写了就不能点 */
  unavailable?: string;
  onChoose: () => void;
}

export interface ListGroup {
  /** 组名。没有组名时，和上一组之间用细线隔开 */
  title?: string;
  items: readonly ListItem[];
}

export interface ListProps {
  groups: readonly ListGroup[];
  /** 件-5：写了就在上方显示搜索框，内容是框里的提示 */
  search?: string;
  /** 件-6：可以连着选几项 */
  multiple?: boolean;
  /** 一项都没有时写什么 */
  empty?: string;
}

const matches = ({ text, sub = "" }: ListItem, query: string) => `${text} ${sub}`.toLowerCase().includes(query);

function RowText({ text, sub }: { text: string; sub: string | undefined }) {
  return (
    <span className={styles.text}>
      <span className={styles.name}>{text}</span>
      {sub && <span className={styles.sub}>{sub}</span>}
    </span>
  );
}

function Row({ item, multiple, onDone }: { item: ListItem; multiple: boolean; onDone: () => void }) {
  const { text, icon, lead, hint, tail, selected, danger, unavailable } = item;
  const choosable = selected !== undefined;
  const choice = multiple ? "menuitemcheckbox" : "menuitemradio";
  const choose = () => {
    if (unavailable) return;
    if (!multiple) onDone();
    item.onChoose();
  };
  return (
    <button
      type="button"
      role={choosable ? choice : "menuitem"}
      aria-checked={choosable ? selected : undefined}
      aria-disabled={unavailable ? true : undefined}
      data-danger={danger || undefined}
      className={styles.row}
      onClick={choose}
    >
      {lead ?? (icon && <Icon name={icon} />)}
      <RowText text={text} sub={unavailable ?? item.sub} />
      {hint && <span className={styles.hint}>{hint}</span>}
      {tail}
      {choosable && <span className={styles.check}>{selected && <Icon name="check" />}</span>}
    </button>
  );
}

const USABLE = 'button:not([aria-disabled="true"])';

/** 件-4：全站点开的列表都是这一种。 */
export function List({ groups, search, multiple = false, empty = "没有找到", onDone }: ListProps & { onDone: () => void }) {
  const [text, setText] = useState("");
  const query = text.trim().toLowerCase();
  const shown = groups
    .map((group) => ({ ...group, items: query ? group.items.filter((item) => matches(item, query)) : group.items }))
    .filter((group) => group.items.length > 0);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const typing = event.target instanceof HTMLInputElement;
    if (typing && event.key === "Enter" && query && !isComposing(event)) {
      event.preventDefault();
      event.currentTarget.querySelector<HTMLElement>(USABLE)?.click();
    } else moveFocus(event, USABLE);
  };

  return (
    <div className={styles.list} onKeyDown={onKeyDown}>
      {search && (
        <div className={styles.search}>
          <Icon name="search" />
          <input value={text} onChange={(event) => setText(event.target.value)} placeholder={search} aria-label={search} />
        </div>
      )}
      <div role="menu" className={styles.rows}>
        {shown.map((group, index) => (
          <div key={group.title ?? index} role="group" aria-label={group.title} className={styles.group}>
            {group.title && <div className={styles.groupTitle}>{group.title}</div>}
            {group.items.map((item) => (
              <Row key={item.id} item={item} multiple={multiple} onDone={onDone} />
            ))}
          </div>
        ))}
        {shown.length === 0 && <p className={styles.empty}>{empty}</p>}
      </div>
    </div>
  );
}

export type ListPopoverProps = ListProps & Omit<PopoverProps, "children" | "head">;

/** 点开一个列表。 */
export function ListPopover({ trigger, title, side, wide, ...list }: ListPopoverProps) {
  return (
    <Popover trigger={trigger} title={title} {...(side && { side })} {...(wide && { wide })}>
      {(close) => <List {...list} onDone={close} />}
    </Popover>
  );
}
