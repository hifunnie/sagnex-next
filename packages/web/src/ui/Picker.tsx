import { TAG_COLORS, type TagColor } from "@sagnex/domain";
import type { ReactNode } from "react";
import { TAG_COLOR_TEXT } from "@/design";
import { IconButton } from "./Button";
import { Icon, type IconName } from "./Icon";
import { ListPopover, type ListPopoverProps, type ListProps } from "./List";
import { ColorDot } from "./Marks";
import styles from "./Picker.module.css";
import type { TriggerProps } from "./Popover";

export interface PickButtonProps extends Partial<TriggerProps> {
  /** 给读屏软件用的名称，例如“排序” */
  label: string;
  icon?: IconName;
  disabled?: boolean;
  /** 左边还连着另一块，合成一个整体 */
  joined?: boolean;
  /** 放在文字后面，例如逾期的数量 */
  extra?: ReactNode;
  children: ReactNode;
}

/** 点开列表或日历的按钮，代替浏览器自带的下拉框。 */
export function PickButton({ label, icon, extra, joined = false, children, ...rest }: PickButtonProps) {
  const named = typeof children !== "string" || label.startsWith(children);
  return (
    <button {...rest} type="button" className={styles.pick} data-joined={joined || undefined} aria-label={named ? label : `${label}：${children}`}>
      {icon && <Icon name={icon} />}
      <span className={styles.value}>{children}</span>
      {extra}
      <span className={styles.arrow}>
        <Icon name="down" small />
      </span>
    </button>
  );
}

export interface PickerProps<T extends string> {
  label: string;
  value: T;
  options: readonly { value: T; text: string; sub?: string; lead?: ReactNode }[];
  onChange: (value: T) => void;
  icon?: IconName;
  search?: string;
  wide?: boolean;
  disabled?: boolean;
}

/** 件-3：选择框，从几项里选一项。 */
export function Picker<T extends string>({ label, value, options, onChange, icon, search, wide = false, disabled = false }: PickerProps<T>) {
  const items = options.map(({ value: id, ...rest }) => ({ ...rest, id, selected: id === value, onChoose: () => onChange(id) }));
  return (
    <ListPopover
      title={label}
      wide={wide}
      groups={[{ items }]}
      {...(search && { search })}
      trigger={(props) => (
        <PickButton {...props} label={label} disabled={disabled} {...(icon && { icon })}>
          {options.find((option) => option.value === value)?.text ?? ""}
        </PickButton>
      )}
    />
  );
}

/** 选标签的颜色，按钮就是现在的颜色。 */
export function ColorPicker({ label, value, onChange }: { label: string; value: TagColor; onChange: (color: TagColor) => void }) {
  const items = TAG_COLORS.map((color) => ({
    id: color,
    text: TAG_COLOR_TEXT[color],
    lead: <ColorDot color={color} />,
    selected: color === value,
    onChoose: () => onChange(color),
  }));
  return (
    <ListPopover
      title="颜色"
      groups={[{ items }]}
      trigger={(props) => (
        <button {...props} type="button" className={styles.color} aria-label={label} data-tip="换颜色">
          <ColorDot color={value} />
        </button>
      )}
    />
  );
}

/** “···”菜单。title 是展开后标题条上的字，不写时和按钮的名称一样。 */
export function Menu({ label, title = label, groups, side = "end" }: { label: string; title?: string } & Pick<ListProps, "groups"> & Pick<ListPopoverProps, "side">) {
  return <ListPopover title={title} side={side} groups={groups} trigger={(props) => <IconButton {...props} icon="more" label={label} />} />;
}
