import { randomBytes } from "node:crypto";
import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, onTestFinished } from "vitest";
import { temporaryFolder } from "../../testing.ts";
import { S3_KEYS, startS3, startWebdav } from "./fakes.ts";
import { SERVICE_KINDS } from "./index.ts";
import { s3Service } from "./s3.ts";
import type { Place } from "./service.ts";
import { webdavService } from "./webdav.ts";

/** 一处可以真的存取的地方，和直接看里面有什么的办法。 */
interface Sample {
  place: Place;
  /** 绕过服务，放进一个别的文件 */
  drop: (name: string, content: string) => void;
}

const SAMPLES: Record<string, () => Sample | Promise<Sample>> = {
  folder: () => {
    const [own, target] = [temporaryFolder(), temporaryFolder()];
    mkdirSync(path.join(target, "下一层"));
    const kind = SERVICE_KINDS.find(({ id }) => id === "folder")!;
    return { place: kind.open({ folder: target }, own), drop: (name, content) => writeFileSync(path.join(target, name), content) };
  },
  webdav: async () => {
    const server = await startWebdav();
    onTestFinished(server.close);
    const values = { url: `${server.url}/dav`, user: "me", password: "应用密码", folder: "我的 备份/Sagnex" };
    const prefix = `/dav/${encodeURIComponent("我的 备份")}/Sagnex/`;
    return { place: webdavService.open(values, ""), drop: (name, content) => void server.files.set(prefix + encodeURIComponent(name), Buffer.from(content)) };
  },
  s3: async () => {
    const server = await startS3();
    onTestFinished(server.close);
    const values = { url: server.url, bucket: "my-bucket", folder: "我的 (备份)/Sagnex", hosted: "", ...S3_KEYS };
    return { place: s3Service.open(values, ""), drop: (name, content) => void server.files.set(`我的 (备份)/Sagnex/${name}`, Buffer.from(content)) };
  },
};

const signal = new AbortController().signal;
const names = async (place: Place) => (await place.list(signal)).map(({ name }) => name).toSorted();

it("备份-5：登记的每种服务都在这里测过，自我介绍也写全了", () => {
  expect(Object.keys(SAMPLES).toSorted()).toEqual(SERVICE_KINDS.map(({ id }) => id).toSorted());
  for (const { name, about, fields } of SERVICE_KINDS) {
    expect(name && about).toBeTruthy();
    expect(new Set(fields.map(({ id }) => id)).size).toBe(fields.length);
  }
});

it("备份-27：说明存在哪里的那句话，不带账号和密码；填得不对也不出错", () => {
  const placeOf = (id: string, values: Record<string, string>) => SERVICE_KINDS.find((kind) => kind.id === id)!.placeOf(values);
  expect(placeOf("folder", { folder: "/media/U盘" })).toBe("/media/U盘");
  expect(placeOf("webdav", { url: "https://me:secret@dav.example.com/dav/", user: "me", password: "secret", folder: "Sagnex" })).toBe("dav.example.com / Sagnex");
  expect(placeOf("s3", { url: "cos.example.com", bucket: "my-bucket", keyId: "ID", secret: "secret", folder: "" })).toBe("cos.example.com / my-bucket");
  for (const { id } of SERVICE_KINDS) expect(placeOf(id, { url: "https://" })).toBe("");
});

describe.each(Object.entries(SAMPLES))("备份-5：%s", (_, make) => {
  it("存进去的能列出来，原样取回，再存同名的会换掉", async () => {
    const { place } = await make();
    expect(await names(place)).toEqual([]);
    const content = randomBytes(300_000);
    await place.put("sagnex-a.enc", content, signal);
    await place.put("sagnex-b.json", Buffer.from("中文"), signal);
    expect(await names(place)).toEqual(["sagnex-a.enc", "sagnex-b.json"]);
    expect((await place.list(signal)).find(({ name }) => name === "sagnex-a.enc")?.bytes).toBe(content.length);
    expect((await place.get("sagnex-a.enc", signal)).equals(content)).toBe(true);
    await place.put("sagnex-a.enc", Buffer.from("新的"), signal);
    expect((await place.get("sagnex-a.enc", signal)).toString()).toBe("新的");
    expect(await names(place)).toHaveLength(2);
    for (const name of ["sagnex-c", "sagnex-d", "sagnex-e"]) await place.put(name, Buffer.from("1"), signal);
    expect(await names(place)).toHaveLength(5);
  });

  it("只删指定的，删没有的也算成功，别人的文件不动", async () => {
    const { place, drop } = await make();
    await place.put("sagnex-a.enc", Buffer.from("1"), signal);
    drop("照片.jpg", "2");
    await place.remove("sagnex-a.enc", signal);
    await place.remove("sagnex-a.enc", signal);
    expect(await names(place)).toEqual(["照片.jpg"]);
    await expect(place.get("sagnex-a.enc", signal)).rejects.toThrow();
  });

  it("取消以后不留下半个文件", async () => {
    const { place } = await make();
    await expect(place.put("sagnex-a.enc", randomBytes(300_000), AbortSignal.abort())).rejects.toThrow();
    expect(await names(place)).toEqual([]);
  });
});

describe("文件夹", () => {
  const open = (folder: string, own = temporaryFolder()) => SERVICE_KINDS.find(({ id }) => id === "folder")!.open({ folder }, own);

  it("备份-8：文件夹不存在时算连不上，不自动新建", async () => {
    const parent = temporaryFolder();
    const place = open(path.join(parent, "U盘"));
    await expect(place.put("a", Buffer.from("1"), signal)).rejects.toMatchObject({ reason: "unreachable" });
    await expect(place.list(signal)).rejects.toMatchObject({ reason: "unreachable" });
    expect(readdirSync(parent)).toEqual([]);
  });

  it("备份-9：不能选 Sagnex 自己的数据文件夹，路径要写完整", async () => {
    const own = temporaryFolder();
    mkdirSync(path.join(own, "backups"));
    for (const folder of [own, path.join(own, "backups"), `${own}/backups/..`]) {
      await expect(open(folder, own).put("a", Buffer.from("1"), signal)).rejects.toMatchObject({ reason: "wrong" });
    }
    expect(() => open("备份")).toThrow("完整的路径");
  });
});
