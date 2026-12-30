import type { ReactNode } from "react";
import styles from "./Icon.module.css";

/** 全站的图标，画在 24×24 的格子里。 */
const PATHS = {
  search: (<><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></>),
  settings: (<><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" /><circle cx="12" cy="12" r="3" /></>),
  plus: <path d="M12 5v14M5 12h14" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  down: <path d="m6 9 6 6 6-6" />,
  left: <path d="m14 6-6 6 6 6" />,
  right: <path d="m10 6 6 6-6 6" />,
  back: <path d="M20 12H5m6-7-7 7 7 7" />,
  check: <path d="m5 12.5 4.5 4.5L19 7" />,
  note: <path d="M5 5h14v11h-8l-4 3.5V16H5z" />,
  link: <path d="M9.5 14.5 14.5 9.5M11 6.5l1.5-1.5a4.2 4.2 0 0 1 6 6L17 12.5M13 17.5 11.5 19a4.2 4.2 0 0 1-6-6L7 11.5" />,
  more: <path d="M5.5 12h.01M12 12h.01M18.5 12h.01" strokeWidth="3" />,
  flow: (<><circle cx="5.5" cy="12" r="2.5" /><circle cx="18.5" cy="6" r="2.5" /><circle cx="18.5" cy="18" r="2.5" /><path d="M8 12c5 0 3-6 8-6m-8 6c5 0 3 6 8 6" /></>),
  card: (<><rect x="4" y="6" width="16" height="12" rx="3" /><path d="M8 10v4" /></>),
  archive: (<><rect x="4" y="4.5" width="16" height="4.5" rx="1.5" /><path d="M5.5 9v10h13V9M10 13h4" /></>),
  trash: <path d="M5 7h14M10 7V4.5h4V7m-7.5 0 1 12.5h9l1-12.5" />,
  tag: (<><path d="M4 5v6.5l8.5 8.5 7-7L11 4.5H4.5z" /><path d="M8 8.5h.01" strokeWidth="2.6" /></>),
  play: <path d="M8.5 5.8v12.4a.9.9 0 0 0 1.4.8l9-6.200a1 1 0 0 0 0-1.600l-9-6.200a.9.9 0 0 0-1.400.800z" fill="currentColor" />,
  pause: <path d="M9 6v12M15 6v12" strokeWidth="2.4" />,
  calendar: (<><rect x="4" y="5.5" width="16" height="14.5" rx="3" /><path d="M4 10.5h16M8.5 3.5v4m7-4v4" /></>),
  star: <path d="m12 4 2.5 5.2 5.7.8-4.1 4 1 5.6-5.1-2.7-5.1 2.7 1-5.6-4.1-4 5.7-.8z" />,
  edit: <path d="M5 19h3.5L19 8.5 15.5 5 5 15.5z" />,
  eye: (<><path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6z" /><circle cx="12" cy="12" r="2.5" /></>),
  sort: <path d="M8 5v14m0 0-3-3m3 3 3-3M16 19V5m0 0-3 3m3-3 3 3" />,
  flag: <path d="M6 20V5h11l-2 4 2 4H6" />,
  undo: <path d="M8 5 4 9l4 4M4.5 9H14a5.5 5.5 0 0 1 0 11h-4" />,
  data: (<><ellipse cx="12" cy="6" rx="7" ry="2.7" /><path d="M5 6v12c0 1.5 3 2.7 7 2.7s7-1.2 7-2.7V6M5 12c0 1.5 3 2.7 7 2.7s7-1.2 7-2.7" /></>),
  unlink: <path d="M9 8H7a4 4 0 0 0 0 8h2m6-8h2a4 4 0 0 1 0 8h-2M12 4v2m0 12v2" />,
  filter: (<><path d="M4 8h10m4 0h2M4 16h2m4 0h10" /><circle cx="16" cy="8" r="2" /><circle cx="8" cy="16" r="2" /></>),
  arrange: <path d="M4 9V5h4m8 0h4v4m0 6v4h-4m-8 0H4v-4" />,
  merge: <path d="M5 5c8 0 5 7 14 7M5 19c8 0 5-7 14-7m-3.5-3.5L19 12l-3.5 3.5" />,
  folder: <path d="M4 7.5a2 2 0 0 1 2-2h3.5l2 2.5H18a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" />,
  log: <path d="M6.5 4h8L18 7.5V20h-11.5zM9.5 10.5h5m-5 3h5m-5 3h3" />,
  computer: (<><rect x="4" y="5" width="16" height="11" rx="2" /><path d="M9 19.5h6M12 16v3.5" /></>),
  cloud: <path d="M7.5 18.5a4 4 0 0 1-.5-7.97 5.2 5.2 0 0 1 10.1-.7A4.3 4.3 0 0 1 16.8 18.5z" />,
  download: <path d="M12 4.5v10.5m0 0-4-4m4 4 4-4M5 19.5h14" />,
  pin: <path d="M9 4.5h6l-1 5.5 3 3.5H7L10 10zM12 13.5v6" />,
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof PATHS;
export const ICON_NAMES = Object.keys(PATHS) as IconName[];

/** 图标只作装饰，含义要写在旁边的文字或按钮的名称里。 */
export function Icon({ name, small = false }: { name: IconName; small?: boolean }) {
  return (
    <svg className={styles.icon} data-small={small || undefined} viewBox="0 0 24 24" aria-hidden="true">
      {PATHS[name]}
    </svg>
  );
}
