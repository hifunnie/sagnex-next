import type { TaskStatus } from "@sagnex/domain";
import { type ReactNode, useId } from "react";
import styles from "./Fields.module.css";
import { Icon } from "./Icon";
import { focusOnShow, isComposing } from "./keys";
import { StatusMark } from "./Marks";

interface FieldProps {
  /** 输入框的名称 */
  label: string;
  /** 旁边已经写了名称时，只留给读屏软件 */
  hideLabel?: boolean;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  readOnly?: boolean;
  maxLength?: number;
  onBlur?: () => void;
  /** 出现时光标就放进去 */
  focused?: boolean;
  /** 输入框下面的说明 */
  about?: string | undefined;
}

function Labelled({ label, hideLabel = false, about, children }: { label: string; hideLabel?: boolean; about?: string | undefined; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className={styles.field}>
      {!hideLabel && (
        <label className={styles.label} htmlFor={id}>
          {label}
        </label>
      )}
      {children(id)}
      {about && <small className={styles.about}>{about}</small>}
    </div>
  );
}

/** 给不是输入框的内容写上同样的小标题。 */
export const Stack = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className={styles.field}>
    <span className={styles.label}>{label}</span>
    {children}
  </div>
);

const nameOf = ({ label, hideLabel }: FieldProps) => (hideLabel ? { "aria-label": label } : {});

/** 一行文字。onEnter 在按回车时触发，正在打拼音时不会。secret：不显示写的字。numeric：手机上弹出数字键盘。 */
export function TextField({ onEnter, focused = false, secret = false, numeric = false, about, ...props }: FieldProps & { onEnter?: () => void; secret?: boolean; numeric?: boolean }) {
  const { label, hideLabel = false, onChange, ...rest } = props;
  return (
    <Labelled label={label} hideLabel={hideLabel} about={about}>
      {(id) => (
        <input
          {...rest}
          {...nameOf(props)}
          ref={focused ? focusOnShow : undefined}
          id={id}
          type={secret ? "password" : "text"}
          inputMode={numeric ? "numeric" : undefined}
          autoComplete={secret ? "new-password" : "off"}
          className={styles.input}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (!onEnter || event.key !== "Enter" || isComposing(event)) return;
            // 回车后光标可能换到多行的框里，不能在那里多出一个空行。
            event.preventDefault();
            onEnter();
          }}
        />
      )}
    </Labelled>
  );
}

/** 多行文字，随内容变高。onSubmit 在按 Ctrl + 回车时触发，正在打拼音时不会。quiet：平时没有边框，鼠标经过时才有。 */
export function TextArea({ onSubmit, focused = false, quiet = false, ...props }: FieldProps & { onSubmit?: () => void; quiet?: boolean }) {
  const { label, hideLabel = false, onChange, ...rest } = props;
  return (
    <Labelled label={label} hideLabel={hideLabel}>
      {(id) => (
        <textarea
          {...rest}
          {...nameOf(props)}
          ref={focused ? focusOnShow : undefined}
          id={id}
          rows={2}
          className={quiet ? styles.inline : styles.input}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || !(event.ctrlKey || event.metaKey) || isComposing(event)) return;
            event.preventDefault();
            onSubmit?.();
          }}
        />
      )}
    </Labelled>
  );
}

/** 看起来是标题，点一下就能改。用在详情里的名称；small 是普通大小的字，用在列表里。 */
export function InlineTitle(props: Omit<FieldProps, "hideLabel" | "focused"> & { small?: boolean }) {
  const { label, onChange, small = false, ...rest } = props;
  // 名称只有一行：回车就是写完了，粘贴进来的换行变成空格。
  const clean = (text: string) => text.replace(/\s*\n\s*/g, " ");
  return (
    <textarea
      {...rest}
      aria-label={label}
      rows={1}
      className={styles.inline}
      data-title={small ? "small" : "large"}
      onChange={(event) => onChange(clean(event.target.value))}
      onKeyDown={(event) => {
        if (event.key !== "Enter" || isComposing(event)) return;
        event.preventDefault();
        event.currentTarget.blur();
      }}
    />
  );
}

export function Switch({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} className={styles.switch} onClick={() => onChange(!on)} />;
}

/** 勾选框，多选时放在每一行最前面。 */
export function Checkbox({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button type="button" role="checkbox" aria-checked={on} aria-label={label} className={styles.checkbox} onClick={() => onChange(!on)}>
      {on && <Icon name="check" small />}
    </button>
  );
}

export interface SegmentsProps<T extends string> {
  label: string;
  value: T;
  /** status 有值时，前面加状态符号，选中后用这个状态的颜色 */
  options: readonly { value: T; text: string; status?: TaskStatus }[];
  onChange: (value: T) => void;
  /** 占满一行，几项一样宽 */
  wide?: boolean;
  disabled?: boolean;
  /** 在浮层里，打开时光标放在选中的一项上 */
  focused?: boolean;
}

/** 件-2：分段切换，选项一直看得见。 */
export function Segments<T extends string>({ label, value, options, onChange, wide = false, disabled = false, focused = false }: SegmentsProps<T>) {
  return (
    <div role="group" aria-label={label} className={styles.segments} data-wide={wide || undefined}>
      {options.map(({ value: option, text, status }) => (
        <button key={option} type="button" data-status={status} data-start={(focused && option === value) || undefined} aria-pressed={option === value} disabled={disabled} onClick={() => onChange(option)}>
          {status && <StatusMark status={status} plain />}
          {text}
        </button>
      ))}
    </div>
  );
}

export interface OptionsProps<T extends string> {
  label: string;
  value: T;
  options: readonly { value: T; text: string; about: string }[];
  onChange: (value: T) => void;
}

/** 几种做法选一种，每种带一句说明。 */
export function Options<T extends string>({ label, value, options, onChange }: OptionsProps<T>) {
  return (
    <div role="group" aria-label={label} className={styles.options}>
      <span className={styles.label}>{label}</span>
      {options.map((option) => (
        <button key={option.value} type="button" aria-pressed={option.value === value} onClick={() => onChange(option.value)}>
          <b>{option.text}</b>
          <small>{option.about}</small>
        </button>
      ))}
    </div>
  );
}
