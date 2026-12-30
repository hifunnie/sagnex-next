import { useId } from "react";
import { BARE_SCALE, BRAND_SIZE, FRAME, FRAME_LINE, LEAF, VEINS } from "./brand-shape";
import styles from "./BrandMark.module.css";

/** 样-8：标志。leaf 纯叶子，mono 单色，framed 带底框。旁边都有文字，所以读屏软件不念。 */
export function BrandMark({ look = "leaf" }: { look?: "leaf" | "mono" | "framed" }) {
  const id = useId();
  const framed = look === "framed";
  return (
    <svg className={styles.mark} data-look={look} viewBox={`0 0 ${BRAND_SIZE} ${BRAND_SIZE}`} aria-hidden="true">
      <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width={BRAND_SIZE} height={BRAND_SIZE}>
        <rect width={BRAND_SIZE} height={BRAND_SIZE} fill="white" />
        {VEINS.full.map(({ d, width }) => (
          <path key={d} d={d} stroke="black" strokeWidth={width} strokeLinecap="round" fill="none" />
        ))}
      </mask>
      {framed && <rect {...FRAME} className={styles.frame} strokeWidth={FRAME_LINE} />}
      <g transform={framed ? undefined : BARE_SCALE}>
        <path className={styles.leaf} d={LEAF} mask={`url(#${id})`} />
      </g>
    </svg>
  );
}
