import type { Scope } from "@sagnex/domain";
import { setReturning } from "@/base/returning";
import { createStore, useStore } from "@/base/store";

export interface Target {
  type: Scope;
  id: string;
}

export type MainPage = "focus" | "all" | "past";
export type Route =
  | { page: MainPage | "gallery" }
  /**
   * open 是抽屉里打开的内容：卡片自己、一条任务流或一个任务。下面两样不写进网址：
   * edit 表示打开后直接改名称；jump 是第几次从别处跳过来，要让人一眼找到它（抽屉-13），0 表示不是跳过来的。
   */
  | { page: "card"; cardId: string; open: Target | null; edit: boolean; jump: number };

const SCOPES: readonly Scope[] = ["task", "stream", "card"];
const PATHS = { focus: "/", all: "/all", past: "/past", gallery: "/gallery" } as const;
const PAGES = ["all", "past", "gallery"] as const;

/** 网址对应哪个页面。不认识的回到聚焦。 */
export function routeOf(pathname: string, search: string): Route {
  const [, cardId] = /^\/cards\/([^/]+)$/.exec(pathname) ?? [];
  if (cardId) {
    const query = new URLSearchParams(search);
    const type = SCOPES.find((scope) => query.has(scope));
    return { page: "card", cardId: decodeURIComponent(cardId), open: type ? { type, id: query.get(type) ?? "" } : null, edit: false, jump: 0 };
  }
  return { page: PAGES.find((name) => PATHS[name] === pathname) ?? "focus" };
}

export function addressOf(route: Route): string {
  if (route.page !== "card") return PATHS[route.page];
  const query = route.open ? `?${route.open.type}=${encodeURIComponent(route.open.id)}` : "";
  return `/cards/${encodeURIComponent(route.cardId)}${query}`;
}

const read = () => routeOf(window.location.pathname, window.location.search);
/** 在程序里已经走了几步，用来判断能不能后退。 */
const depth = () => (window.history.state as { depth?: number } | null)?.depth ?? 0;

const store = createStore<Route>(read());
window.addEventListener("popstate", () => {
  setReturning(true);
  store.set(read());
});

export const currentPage = () => store.get().page;

/** 打开另一个页面，可以用浏览器的后退键返回。 */
export function openPage(route: Route): void {
  if (addressOf(route) === addressOf(store.get())) return;
  window.history.pushState({ depth: depth() + 1 }, "", addressOf(route));
  setReturning(false);
  store.set(route);
  window.scrollTo(0, 0);
}

/** 回到来的地方。直接打开网址进来时，回到聚焦页。 */
export function goBack(): void {
  if (depth() > 0) window.history.back();
  else openPage({ page: "focus" });
}

/** 打开一张卡片，也可以同时打开里面的一项内容。已经在这张卡片里时只换抽屉，“返回”仍回到来时的页面（顶-2）。 */
export function openCard(cardId: string, open: Target | null = null, edit = false): void {
  jumps += 1;
  show({ page: "card", cardId, open, edit, jump: jumps });
}

/** 在图上直接点它自己。本来就看着它，不用提醒在哪里（抽屉-13）。 */
export function pickInCard(cardId: string, open: Target, edit = false): void {
  show({ page: "card", cardId, open, edit, jump: 0 });
}

let jumps = 0;

function show(route: Extract<Route, { page: "card" }>): void {
  const now = store.get();
  if (now.page !== "card" || now.cardId !== route.cardId) return openPage(route);
  window.history.replaceState(window.history.state, "", addressOf(route));
  store.set(route);
}

export const useRoute = () => useStore(store);
