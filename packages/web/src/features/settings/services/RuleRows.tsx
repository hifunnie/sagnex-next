import { BACKUP_EVERY, type BackupRules, KEEP_DAYS } from "@sagnex/domain";
import { Picker, SettingRow, Switch } from "@/ui";
import { EVERY_TEXT, keepDaysText } from "./text";

export interface PickRowProps<T extends string | number | null> {
  title: string;
  about?: string;
  value: T;
  options: readonly T[];
  textOf: (value: T) => string;
  disabled?: boolean;
  onChange: (value: T) => void;
}

/** 从几项里选一项的规则。 */
export function PickRow<T extends string | number | null>({ title, about, value, options, textOf, disabled = false, onChange }: PickRowProps<T>) {
  return (
    <SettingRow title={title} about={about}>
      <Picker
        label={title}
        value={String(value)}
        options={options.map((option) => ({ value: String(option), text: textOf(option) }))}
        disabled={disabled}
        onChange={(chosen) => onChange(options.find((option) => String(option) === chosen)!)}
      />
    </SettingRow>
  );
}

interface RowProps<T> {
  value: T;
  disabled?: boolean;
  onChange: (value: T) => void;
}

// 下面三项，添加和管理时都有（设置-9）。
export const EveryRow = ({ options = BACKUP_EVERY, ...props }: RowProps<BackupRules["every"]> & { options?: readonly BackupRules["every"][] }) => (
  <PickRow {...props} title="多久备份一次" about="Sagnex 开着才能备份，错过了会在下次打开时补上" options={options} textOf={(every) => EVERY_TEXT[every]} />
);
export const KeepDaysRow = (props: RowProps<BackupRules["keepDays"]>) => (
  <PickRow {...props} title="留多久" about="今天的都留着，更早的每天只留最后一份" options={KEEP_DAYS} textOf={keepDaysText} />
);

export const PLAIN = "能打开那个位置的人，都能看到你的计划";
export const EncryptRow = ({ value, onChange }: RowProps<boolean>) => (
  <SettingRow title="加密" about={value ? "存出去的内容要用备份密码才能打开" : `没有加密，${PLAIN}`} problem={!value}>
    <Switch label="加密" on={value} onChange={onChange} />
  </SettingRow>
);
