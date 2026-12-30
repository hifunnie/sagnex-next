import { expect, it, onTestFinished } from "vitest";
import { startWebdav } from "./fakes.ts";
import { checkedAddress } from "./online.ts";
import { webdavService } from "./webdav.ts";

const signal = new AbortController().signal;
async function start(change: Record<string, string> = {}) {
  const server = await startWebdav();
  onTestFinished(server.close);
  const place = webdavService.open({ url: `${server.url}/dav/`, user: "me", password: "应用密码", folder: "Sagnex", ...change }, "");
  return { server, place, put: () => place.put("a.enc", Buffer.from("1"), signal) };
}

it("备份-10：网上的地址只能用 https，本机和局域网可以用 http", () => {
  for (const url of ["http://dav.example.com/", "http://8.8.8.8/", "http://172.32.0.1/", "http://10.example.com/", "http://127.0.0.1.example.com/", "ftp://nas.local/"]) {
    expect(() => checkedAddress(url), url).toThrow();
  }
  for (const url of ["https://dav.example.com", "http://192.168.1.5:5005/dav", "http://localhost:80", "http://nas.local", "http://[::1]:8080"]) {
    expect(checkedAddress(url).pathname.endsWith("/"), url).toBe(true);
  }
  expect(checkedAddress("dav.example.com/dav").href).toBe("https://dav.example.com/dav/");
  expect(() => checkedAddress("https://me:pw@dav.example.com")).toThrow("不要带账号和密码");
});

it("备份-11：对方要求转到别处时不跟过去", async () => {
  const other = await start();
  const { server, put } = await start();
  server.answer = { status: 302, headers: { location: `${other.server.url}/dav/` } };
  await expect(put()).rejects.toMatchObject({ reason: "wrong" });
  expect(other.server.asked).toEqual([]);
});

it("各种没成功的原因都分得清", async () => {
  const { server, place, put } = await start();
  const reasons = { 401: "wrong", 403: "wrong", 507: "full", 503: "unreachable", 429: "unreachable", 400: "other" };
  for (const [status, reason] of Object.entries(reasons)) {
    server.answer = { status: Number(status) };
    await expect(put(), status).rejects.toMatchObject({ reason });
    await expect(place.list(signal), status).rejects.toMatchObject({ reason });
  }
  server.answer = { status: 200, body: "<html>网页</html>" };
  await expect(place.list(signal)).rejects.toThrow("不是 WebDAV");
  server.close();
  await expect(put()).rejects.toMatchObject({ reason: "unreachable" });
});

it("密码不对，或地址里没有这一层时说明；不写文件夹就存在最外面", async () => {
  await expect((await start({ password: "错的" })).put()).rejects.toMatchObject({ reason: "wrong" });
  const { server } = await start();
  const wrong = webdavService.open({ url: `${server.url}/没有/`, user: "me", password: "应用密码", folder: "Sagnex" }, "");
  await expect(wrong.put("a.enc", Buffer.from("1"), signal)).rejects.toThrow("核对地址");
  const outer = await start({ folder: "" });
  await outer.put();
  expect([...outer.server.files.keys()]).toEqual(["/dav/a.enc"]);
  expect(() => webdavService.open({ url: "https://a.example", folder: "../别处" }, "")).toThrow();
});
