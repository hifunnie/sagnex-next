import { createServer, type RequestListener } from "node:http";
import type { AddressInfo } from "node:net";
import { readdirSync } from "node:fs";
import path from "node:path";
import { type EditService, LOCAL_BACKUPS } from "@sagnex/domain";
import { expect, it, onTestFinished, vi } from "vitest";
import { temporaryFolder } from "../testing.ts";
import { BACKUP, start } from "./keeper-fakes.ts";
import { BackupKeeper } from "./keeper.ts";
import { openServiceStore } from "./service-store.ts";

/** 接上真的 putget。 */
function real() {
  const dataFolder = temporaryFolder();
  const keeper = new BackupKeeper({ store: openServiceStore(dataFolder), dataFolder, makeBackup: () => BACKUP, onChange: () => undefined });
  const { form } = start();
  const add = (kind: string, values: Record<string, string>) => keeper.add(form({ kind, values }));
  return { dataFolder, keeper, add };
}

/** 本机的一个网站，这样回答每个请求。 */
async function site(answer: RequestListener): Promise<string> {
  const http = createServer(answer);
  await new Promise<void>((ready) => http.listen(0, "127.0.0.1", ready));
  onTestFinished(() => {
    http.close();
    http.closeAllConnections();
  });
  return `http://127.0.0.1:${(http.address() as AddressInfo).port}/`;
}

it("备份-5 备份-45：putget 的四种服务都在，网上的默认放在 Sagnex 文件夹，客户端要自己填", () => {
  const { kinds } = real().keeper.view();
  expect(kinds.map(({ id }) => id)).toEqual(["folder", "webdav", "s3", "gdrive"]);
  for (const { online, fields } of kinds) if (online) expect(fields.find(({ id }) => id === "folder")?.initial).toBe("Sagnex");
  const google = kinds.find(({ id }) => id === "gdrive")!.fields;
  expect(google.filter(({ id }) => id.startsWith("client")).map(({ initial, required }) => [initial, required])).toEqual([["", true], ["", true]]);
});

it("备份-8 备份-9：文件夹不在时不新建；不能选自己的数据文件夹；选对了就存进去", async () => {
  const { dataFolder, keeper, add } = real();
  const disk = temporaryFolder();
  await expect(add("folder", { folder: path.join(disk, "没有") })).rejects.toThrow("找不到这个文件夹");
  expect(readdirSync(disk)).toEqual([]);
  await expect(add("folder", { folder: dataFolder })).rejects.toThrow("请换一个");
  await add("folder", { folder: disk });
  await vi.waitFor(() => expect(keeper.view().services.at(-1)).toMatchObject({ place: disk, busy: false, problem: null }));
  expect(readdirSync(disk)).toHaveLength(1);
});

it("备份-10 备份-11 备份-27：网上只用 https，不跟着转到别处，只收到一半也说明，原因里没有密码", async () => {
  const { keeper, add } = real();
  const visited = vi.fn();
  const other = await site((_, res) => void res.end(visited()));
  const moved = await site((_, res) => void res.writeHead(302, { location: other }).end());
  const broken = await site((_, res) => void res.writeHead(207, { "content-length": "9999" }).write("<d:multi", () => res.destroy()));
  const reasons: string[] = [];
  for (const url of ["http://dav.example.com/", moved, broken]) {
    await add("webdav", { url, user: "账号-1", password: "口令-1" }).catch((error: Error) => reasons.push(error.message));
  }
  expect(reasons).toEqual([expect.stringContaining("https"), expect.stringContaining("转到别的地址"), expect.stringContaining("断了")]);
  expect(reasons.join()).not.toMatch(/口令-1|账号-1/);
  expect(visited).not.toHaveBeenCalled();
  expect(keeper.view().services.map(({ id }) => id)).toEqual([LOCAL_BACKUPS]);
});

const SIGNED = { kind: "signed", values: { client: "客户端-1", token: "口令-1" } };

it("备份-46：同意以后才能启用，凭证只留在这边，密码空着时用保存的重新登录", async () => {
  const { keeper, state, add } = start();
  await expect(keeper.add({ ...SIGNED, name: "盘", encrypted: false, rules: keeper.view().services[0]!.rules, password: null })).rejects.toThrow("还没有填：登录");
  const offer = await keeper.startLogin({ ...SIGNED, service: null });
  expect(offer).toMatchObject({ url: "https://login.example", code: "ABCD" });
  await vi.waitFor(() => expect(keeper.logins.stateOf(offer.id)).toEqual({ state: "done" }));
  const id = await add({ ...SIGNED, values: { ...SIGNED.values, login: offer.id } });
  expect(state.opened.at(-1)).toMatchObject({ login: "凭证-1" });
  expect(keeper.view().services.at(-1)).toMatchObject({ values: { client: "客户端-1" }, savedSecrets: ["token", "login"] });
  expect(JSON.stringify(keeper.view())).not.toContain("凭证-1");
  await keeper.startLogin({ kind: "signed", values: { client: "客户端-1", token: "" }, service: id });
  expect(state.asked.at(-1)).toEqual({ client: "客户端-1", token: "口令-1" });
});

it("备份-46：同一时间只等一个，关掉就作废，没同意时说明原因", async () => {
  const { keeper, state } = start();
  state.finish = (signal) => new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason as Error)));
  const first = await keeper.startLogin({ ...SIGNED, service: null });
  expect(keeper.logins.stateOf(first.id)).toEqual({ state: "waiting" });
  const second = await keeper.startLogin({ ...SIGNED, service: null });
  expect(() => keeper.logins.stateOf(first.id)).toThrow("作废");
  keeper.logins.cancel();
  expect(() => keeper.logins.tokenOf(second.id)).toThrow("作废");
  state.finish = () => Promise.reject(new Error("口令-1"));
  const third = await keeper.startLogin({ ...SIGNED, service: null });
  await vi.waitFor(() => expect(keeper.logins.stateOf(third.id)).toEqual({ state: "failed", text: "出了意外的问题。" }));
});

it("备份-47：只改名称不用重新登录，改了客户端要重新登录", async () => {
  const { keeper, add, view } = start();
  const offer = await keeper.startLogin({ ...SIGNED, service: null });
  await vi.waitFor(() => expect(keeper.logins.stateOf(offer.id)).toEqual({ state: "done" }));
  const id = await add({ ...SIGNED, values: { ...SIGNED.values, login: offer.id } });
  const edit = (values: EditService["values"]) => keeper.edit(id, { name: "新名称", values: { client: "客户端-1", token: "", login: "", ...values } });
  await edit({});
  expect(view(id).name).toBe("新名称");
  await expect(edit({ client: "客户端-2" })).rejects.toThrow("要重新登录");
  await expect(edit({ token: "口令-2" })).rejects.toThrow("要重新登录");
});
