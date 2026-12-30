/** 画布不认识 var(--名称)，这里把总控里的颜色读出来给它用。名称和 tokens.css 里的一样，去掉前面的横线。 */
const NAMES = [
  "font",
  "text-main",
  "text-soft",
  "text-faint",
  "bg-surface",
  "bg-subtle",
  "accent-deep",
  "todo-mark",
  "doing-mark",
  "doing-soft",
  "paused-mark",
  "paused-soft",
  "done-mark",
  "past-done",
  "past-edge",
  "past-shade",
  "past-wire",
  "past-trail",
  "past-flow",
  "past-glow",
  "past-link",
  "past-note",
] as const;

export type Paint = Record<(typeof NAMES)[number], string>;

export function readPaint(): Paint {
  const style = getComputedStyle(document.documentElement);
  return Object.fromEntries(NAMES.map((name) => [name, style.getPropertyValue(`--${name}`).trim()])) as Paint;
}
