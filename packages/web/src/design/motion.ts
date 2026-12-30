/** 减少动画：设置里选了，或电脑设置了，就在页面最外层做上标记，base.css 据此关掉动画。 */
const system = window.matchMedia("(prefers-reduced-motion: reduce)");
let chosen = false;

function apply(): void {
  document.documentElement.toggleAttribute("data-calm", chosen || system.matches);
}

export function setCalm(calm: boolean): void {
  chosen = calm;
  apply();
}

/** 程序启动时调用一次。 */
export function watchMotion(): void {
  system.addEventListener("change", apply);
  apply();
}
