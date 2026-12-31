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
  onChoose?: () => void;
  /** 点了以后，在同一个浮层里换成另一个列表 */
  next?: () => ListPage;
}

export interface ListGroup {
  /** 组名。没有组名时，和上一组之间用细线隔开 */
  title?: string;
  items: readonly ListItem[];
}

export interface ListProps {
  /** 内容多、要算一会儿的，写成函数，打开时才算 */
  groups: readonly ListGroup[] | (() => readonly ListGroup[]);
  /** 件-5：写了就在上方显示搜索框，内容是框里的提示 */
  search?: string;
  /** 列表要跟着输入的文字重新查时才写，写了就不用 groups 里的 */
  find?: (query: string) => readonly ListGroup[];
  /** 件-6：可以连着选几项 */
  multiple?: boolean;
  /** 一项都没有时写什么 */
  empty?: string;
}

export interface ListPage extends ListProps {
  title: string;
}

const groupsOf = ({ groups }: Pick<ListProps, "groups">) => (typeof groups === "function" ? groups() : groups);

const matches = ({ text, sub = "" }: ListItem, query: string) => `${text} ${sub}`.toLowerCase().includes(query);

function RowText({ text, sub }: { text: string; sub: string | undefined }) {
  return (
    <span className={styles.text}>
      <span className={styles.name}>{text}</span>
      {sub && <span className={styles.sub}>{sub}</span>}
    </span>
  );
}

const roleOf = (choosable: boolean, multiple: boolean) => {
  if (!choosable) return "menuitem";
  return multiple ? "menuitemcheckbox" : "menuitemradio";
};

interface RowActions {
  onDone: () => void;
  onNext: (itemId: string) => void;
}

function Row({ item, multiple, onDone, onNext }: RowActions & { item: ListItem; multiple: boolean }) {
  const { text, icon, lead, hint, tail, selected, danger, unavailable } = item;
  const choosable = selected !== undefined;
  const choose = () => {
    if (unavailable) return;
    if (item.next) return onNext(item.id);
    if (!multiple || !choosable) onDone();
    item.onChoose?.();
  };
  return (
    <button
      type="button"
      role={roleOf(choosable, multiple)}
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
      {item.next && <Icon name="right" small />}
      {choosable && <span className={styles.check}>{selected && <Icon name="check" />}</span>}
    </button>
  );
}

const USABLE = 'button:not([aria-disabled="true"])';

/** 件-4：全站点开的列表都是这一种。 */
export function List({ groups, find, search, multiple = false, empty = "没有找到", onDone, onNext }: ListProps & RowActions) {
  const [text, setText] = useState("");
  const query = text.trim().toLowerCase();
  const filtered = () => groupsOf({ groups }).map((group) => ({ ...group, items: query ? group.items.filter((item) => matches(item, query)) : group.items }));
  const shown = (find ? find(text.trim()) : filtered()).filter((group) => group.items.length > 0);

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
      <div role="menu" className={styles.rows} data-ready={query !== "" || undefined}>
        {shown.map((group, index) => (
          <div key={group.title ?? index} role="group" aria-label={group.title} className={styles.group}>
            {group.title && <div className={styles.groupTitle}>{group.title}</div>}
            {group.items.map((item) => (
              <Row key={item.id} item={item} multiple={multiple} onDone={onDone} onNext={onNext} />
            ))}
          </div>
        ))}
        {shown.length === 0 && <p className={styles.empty}>{empty}</p>}
      </div>
    </div>
  );
}

export type ListPopoverProps = ListProps & Pick<PopoverProps, "trigger" | "title" | "side" | "wide" | "opened" | "onState">;

/** 点开一个列表。 */
export function ListPopover({ trigger, title, side, wide, opened, onState, ...list }: ListPopoverProps) {
  const [from, setFrom] = useState<string | null>(null);
  const first: ListPage = { title, ...list };
  // 每次都重新取一遍，换过去的列表里内容变了也能跟上。
  const next = from === null ? undefined : groupsOf(list).flatMap(({ items }) => items).find((item) => item.id === from)?.next;
  const { title: shownTitle, ...shown } = next?.() ?? first;
  return (
    <Popover
      title={shownTitle}
      trigger={({ onClick, ...props }) =>
        trigger({
          ...props,
          onClick: () => {
            setFrom(null);
            onClick();
          },
        })
      }
      {...(side && { side })}
      {...(wide && { wide })}
      {...(opened && { opened })}
      {...(onState && { onState })}
    >
      {(close) => <List key={from} {...shown} onDone={close} onNext={setFrom} />}
    </Popover>
  );
}
