import styles from "./LinkNote.module.css";
import { Popover, PopoverBody } from "./Popover";

/** 有说明的先后线中间的小圆点，停着就能看，点一下固定住（详情-26）。 */
export function LinkNote({ text, left, top }: { text: string; left: number; top: number }) {
  return (
    <span className={styles.spot} style={{ left, top }}>
      <Popover title="先后的说明" hover trigger={(props) => <button {...props} type="button" className={styles.dot} aria-label={`先后的说明：${text}`} />}>
        {() => (
          <PopoverBody>
            <p className={styles.text}>{text}</p>
          </PopoverBody>
        )}
      </Popover>
    </span>
  );
}
