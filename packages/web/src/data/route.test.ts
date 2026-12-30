import { expect, it, vi } from "vitest";

vi.hoisted(() => vi.stubGlobal("window", { location: { pathname: "/", search: "" }, addEventListener: () => undefined }));
const { addressOf, routeOf } = await import("./route");

it("顶-1 每个页面有自己的网址，来回换算不变，不认识的回到聚焦", () => {
  for (const address of ["/", "/all", "/past", "/gallery", "/cards/a%2Fb", "/cards/c1?task=t%201", "/cards/c1?stream=s1"]) {
    const [pathname = "", search = ""] = address.split("?");
    expect(addressOf(routeOf(pathname, search))).toBe(address);
  }
  expect(routeOf("/nothing", "")).toEqual({ page: "focus" });
});
