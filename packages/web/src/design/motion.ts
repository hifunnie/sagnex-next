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

/** 弹窗后面的页面要不要模糊（设置-4）。和减少动画互不影响。 */
export const setBlur = (blur: boolean): void => void document.documentElement.toggleAttribute("data-blur", blur);

/** 用画布画的动画没有样式可关，自己来问。 */
export const isCalm = (): boolean => document.documentElement.hasAttribute("data-calm");

/** 程序启动时调用一次。 */
export function watchMotion(): void {
  system.addEventListener("change", apply);
  apply();
}
