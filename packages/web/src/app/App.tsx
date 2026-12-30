import { lazy, Suspense } from "react";
import { Overlays } from "@/ui";
import styles from "./App.module.css";

const Gallery = lazy(() => import("@/gallery/Gallery"));

/** 程序的最外层。页面从第 3 阶段开始一个个加进来，现在只有样式总览。 */
export function App() {
  const inGallery = window.location.pathname === "/gallery";
  return (
    <>
      {inGallery ? (
        <Suspense>
          <Gallery />
        </Suspense>
      ) : (
        <main className={styles.start}>
          <h1>Sagnex 新版</h1>
          <p>页面还没有开始做，现在可以看样式总览。</p>
          <a href="/gallery">打开样式总览</a>
        </main>
      )}
      <Overlays />
    </>
  );
}
