import type { ButtonHTMLAttributes, ReactNode } from "react";
import styles from "./Button.module.css";
import { Icon, type IconName } from "./Icon";

export type ButtonKind = "normal" | "primary" | "quiet" | "danger" | "danger-fill";

type NativeProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className" | "style" | "type">;

export interface ButtonProps extends NativeProps {
  kind?: ButtonKind;
  small?: boolean;
  icon?: IconName;
  /** 打开着的内容，例如“显示已完成”。不传表示它不是开关 */
  on?: boolean;
  children: ReactNode;
}

export function Button({ kind = "normal", small = false, icon, on, children, ...rest }: ButtonProps) {
  return (
    <button {...rest} type="button" className={styles.button} data-kind={kind} data-small={small || undefined} aria-pressed={on}>
      {icon && <Icon name={icon} />}
      {children}
    </button>
  );
}

export interface IconButtonProps extends NativeProps {
  icon: IconName;
  /** 按钮的名称，鼠标停留时也会显示 */
  label: string;
}

export function IconButton({ icon, label, ...rest }: IconButtonProps) {
  return (
    <button {...rest} type="button" className={styles.iconButton} aria-label={label} data-tip={label}>
      <Icon name={icon} />
    </button>
  );
}
