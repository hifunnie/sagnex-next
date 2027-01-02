import { useEffect, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { openDialogs } from "./Dialog";
import { Icon } from "./Icon";
import styles from "./Overlays.module.css";
import { place } from "./place";
import { useStore } from "@/base/store";
import { hideToast, pauseToast, resumeToast, type Toast, toastStore } from "./toast";

function ToastBar({ id, text, onUndo, problem, onRetry }: Toast) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    // 弹窗和提示同时变化时，弹窗可能刚被移走。随后会换到新的位置重新显示。
    if (ref.current?.isConnected) ref.current.showPopover();
  }, []);
  const action = onUndo ?? onRetry;
  return (
    <div
      ref={ref}
      popover="manual"
      role={problem ? "alert" : "status"}
      className={styles.toast}
      data-problem={problem || undefined}
      onPointerEnter={pauseToast}
      onPointerLeave={resumeToast}
    >
      <span>{text}</span>
      {action && (
        <button
          type="button"
          onClick={() => {
            hideToast(id);
            action();
          }}
        >
          {onUndo ? "撤销" : "重试"}
        </button>
      )}
      {onRetry && (
        <button type="button" aria-label="关闭提示" onClick={() => hideToast(id)}>
          <Icon name="close" small />
        </button>
      )}
      {onUndo && <i className={styles.time} />}
    </div>
  );
}

const TIP_DELAY_MS = 160;

/** 件-10：鼠标停在写了 data-tip 的地方时，显示那段文字。 */
function Tip() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    /** 鼠标现在停在哪一处 */
    let over: HTMLElement | null = null;
    const close = () => {
      if (el.matches(":popover-open")) el.hidePopover();
    };
    const hide = () => {
      clearTimeout(timer);
      close();
    };
    const show = (anchor: HTMLElement) => {
      // 已经点开的按钮不再提示，免得盖住浮层。
      if (!anchor.isConnected || anchor.getAttribute("aria-expanded") === "true") return;
      el.textContent = anchor.dataset["tip"] ?? "";
      el.showPopover();
      const view = { width: document.body.clientWidth, height: window.innerHeight };
      const at = place(anchor.getBoundingClientRect(), { width: el.offsetWidth, height: el.offsetHeight }, view, "center");
      el.style.setProperty("--at-left", `${at.left}px`);
      el.style.setProperty("--at-top", `${at.top}px`);
    };
    const onOver = (event: PointerEvent) => {
      const anchor = (event.target as Element).closest<HTMLElement>("[data-tip]");
      // 按钮里面有图标和字，从一个移到另一个，还是同一处。
      if (anchor === over) return;
      over = anchor;
      hide();
      if (anchor && event.pointerType === "mouse") timer = setTimeout(() => show(anchor), TIP_DELAY_MS);
    };
    document.addEventListener("pointerover", onOver);
    document.addEventListener("pointerdown", hide);
    document.addEventListener("keydown", hide);
    window.addEventListener("scroll", close, true);
    return () => {
      hide();
      document.removeEventListener("pointerover", onOver);
      document.removeEventListener("pointerdown", hide);
      document.removeEventListener("keydown", hide);
      window.removeEventListener("scroll", close, true);
    };
  }, []);
  return <div ref={ref} popover="manual" aria-hidden="true" className={styles.tip} />;
}

/** 底部提示和文字提示。整个程序只在最外层放一个。 */
export function Overlays() {
  const toast = useStore(toastStore);
  const dialogs = useStore(openDialogs);
  return (
    <>
      {toast && createPortal(<ToastBar key={toast.id} {...toast} />, dialogs.at(-1) ?? document.body)}
      <Tip />
    </>
  );
}
