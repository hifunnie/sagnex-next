import { type ButtonHTMLAttributes, type ReactNode, useRef } from "react";
import styles from "./Button.module.css";
import { Icon, type IconName } from "./Icon";
import { focusOnShow } from "./keys";

export type ButtonKind = "normal" | "primary" | "quiet" | "danger" | "danger-fill";

type NativeProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className" | "style" | "type">;

export interface ButtonProps extends NativeProps {
  kind?: ButtonKind;
  small?: boolean;
  icon?: IconName;
  /** 打开着的内容，例如“显示已完成”。不传表示它不是开关 */
  on?: boolean;
  /** 窄屏时只留图标（通-4），所以要有图标 */
  collapse?: boolean;
  /** 出现时光标就放进去 */
  focused?: boolean;
  children: ReactNode;
}

export function Button({ kind = "normal", small = false, icon, on, collapse = false, focused = false, children, ...rest }: ButtonProps) {
  return (
    <button {...rest} ref={focused ? focusOnShow : undefined} data-start={focused || undefined} type="button" className={styles.button} data-kind={kind} data-small={small || undefined} aria-pressed={on}>
      {icon && <Icon name={icon} />}
      {collapse ? <span className={styles.collapse}>{children}</span> : children}
    </button>
  );
}

export interface IconButtonProps extends NativeProps {
  icon: IconName;
  /** 按钮的名称，鼠标停留时也会显示 */
  label: string;
  /** 右上角加一个小红点，说明有事要看 */
  marked?: boolean;
}

export function IconButton({ icon, label, marked = false, ...rest }: IconButtonProps) {
  return (
    <button {...rest} type="button" className={styles.iconButton} data-marked={marked || undefined} aria-label={label} data-tip={label}>
      <Icon name={icon} />
    </button>
  );
}

export interface FileButtonProps extends Pick<ButtonProps, "kind" | "disabled" | "children"> {
  /** 只能选哪种文件，例如 .json */
  accept: string;
  onPick: (file: File) => void;
}

/** 选一个文件。点按钮打开电脑的文件选择窗口。 */
export function FileButton({ accept, onPick, ...button }: FileButtonProps) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button {...button} onClick={() => input.current?.click()} />
      <input
        ref={input}
        type="file"
        hidden
        accept={accept}
        onChange={(event) => {
          const [file] = event.target.files ?? [];
          // 清空后，再选同一个文件也有反应。
          event.target.value = "";
          if (file) onPick(file);
        }}
      />
    </>
  );
}
