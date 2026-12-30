import { BasicSamples } from "./BasicSamples";
import { CardSamples } from "./CardSamples";
import { ControlSamples } from "./ControlSamples";
import { DetailSamples } from "./DetailSamples";
import { FindSamples } from "./FindSamples";
import { FloatingSamples } from "./FloatingSamples";
import { PastSamples } from "./PastSamples";
import { SettingSamples } from "./SettingSamples";
import styles from "./Gallery.module.css";

/** 样-7：样式总览，列出全部公用零件。改了零件先看这一页。 */
export default function Gallery() {
  return (
    <main className={styles.page}>
      <header>
        <h1>样式总览</h1>
        <p className={styles.about}>全站的样子都从这里来，改一处，所有页面一起变。这里都是示例，点了不会保存。</p>
      </header>
      <CardSamples />
      <DetailSamples />
      <FindSamples />
      <PastSamples />
      <FloatingSamples />
      <SettingSamples />
      <ControlSamples />
      <BasicSamples />
    </main>
  );
}
