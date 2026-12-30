import styles from "./Stepper.module.css";
import { Icon, type IconName } from "./Icon";

export interface StepperProps {
  /** 切换的是什么，例如“任务流” */
  label: string;
  icon: IconName;
  /** 现在是第几个，从 0 开始 */
  index: number;
  count: number;
  onChange: (index: number) => void;
}

/** 左右切换。只有一个可选时变淡，但一直显示。 */
export function Stepper({ label, icon, index, count, onChange }: StepperProps) {
  const only = count < 2;
  const step = (by: number) => onChange((index + by + count) % count);
  return (
    <span role="group" aria-label={label} className={styles.stepper} data-only={only || undefined}>
      <button type="button" aria-label={`上一个${label}`} disabled={only} onClick={() => step(-1)}>
        <Icon name="left" small />
      </button>
      <span className={styles.value} data-tip={`${label} ${index + 1}/${count}`}>
        <Icon name={icon} small />
        {index + 1}/{count}
      </span>
      <button type="button" aria-label={`下一个${label}`} disabled={only} onClick={() => step(1)}>
        <Icon name="right" small />
      </button>
    </span>
  );
}
