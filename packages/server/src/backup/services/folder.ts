import { open, readdir, readFile, realpath, rename, rm, stat } from "node:fs/promises";
import path from "node:path";
import { PART, type Place, type ServiceKind, ServiceProblem } from "./service.ts";

const PROBLEMS: Readonly<Record<string, ServiceProblem>> = {
  ENOENT: new ServiceProblem("unreachable", "找不到这个文件夹。U 盘或移动硬盘要先插好"),
  EIO: new ServiceProblem("unreachable", "读写出错，U 盘或移动硬盘可能松了"),
  ENOTDIR: new ServiceProblem("wrong", "这不是一个文件夹"),
  EACCES: new ServiceProblem("wrong", "没有权限读写这个文件夹"),
  EPERM: new ServiceProblem("wrong", "没有权限读写这个文件夹"),
  EROFS: new ServiceProblem("wrong", "这个文件夹只能读，不能写"),
  ENOSPC: new ServiceProblem("full", "空间不够了"),
  EDQUOT: new ServiceProblem("full", "空间不够了"),
};

async function explained<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    throw PROBLEMS[(error as NodeJS.ErrnoException).code ?? ""] ?? error;
  }
}

/** 备份-9：不能放在 Sagnex 自己的数据文件夹里。连接指过去的也算。 */
async function checkedFolder(folder: string, dataFolder: string): Promise<string> {
  const [target, own] = await Promise.all([realpath(folder), realpath(dataFolder)]);
  const inside = path.relative(own, target);
  if (inside === "" || !(inside.startsWith("..") || path.isAbsolute(inside))) {
    throw new ServiceProblem("wrong", "这是 Sagnex 自己的数据文件夹，和原数据放在一起起不到备份的作用，请换一个");
  }
  return target;
}

/** 存取一个文件夹。每次用之前先问一遍它在哪里，不能用时在 locate 里抛出原因。 */
export function folderPlace(locate: () => Promise<string>): Place {
  const inFolder = <T>(work: (folder: string) => Promise<T>) => explained(async () => work(await locate()));
  return {
    put: (name, content, signal) =>
      inFolder(async (target) => {
        const part = path.join(target, name + PART);
        try {
          const file = await open(part, "w", 0o600);
          try {
            await file.writeFile(content, { signal });
            // 真正写进 U 盘才算完，不然马上拔掉会丢。
            await file.sync();
          } finally {
            await file.close();
          }
          await rename(part, path.join(target, name));
        } catch (error) {
          await rm(part, { force: true }).catch(() => undefined);
          throw error;
        }
      }),
    list: () =>
      inFolder(async (target) => {
        const files = (await readdir(target, { withFileTypes: true })).filter((entry) => entry.isFile());
        const sized = files.map(async ({ name }) => {
          const found = await stat(path.join(target, name)).catch(() => null);
          return { name, bytes: found?.size ?? null };
        });
        return Promise.all(sized);
      }),
    get: (name, signal) => inFolder((target) => readFile(path.join(target, name), { signal })),
    remove: (name) => inFolder((target) => rm(path.join(target, name), { force: true })),
  };
}

export const folderService: ServiceKind = {
  id: "folder",
  name: "文件夹",
  about: "U 盘、移动硬盘，或网盘软件自动同步的文件夹",
  online: false,
  fields: [
    {
      id: "folder",
      label: "文件夹位置",
      kind: "text",
      required: true,
      initial: "",
      example: "/media/用户名/U盘/备份",
      about: "完整的路径，要先建好这个文件夹",
    },
  ],
  placeOf: ({ folder = "" }) => folder,
  open: ({ folder = "" }, dataFolder) => {
    if (!path.isAbsolute(folder)) throw new ServiceProblem("wrong", "请填写完整的路径，以 / 开头");
    // 文件夹不存在时不新建，不然 U 盘没插时，会悄悄存到本机硬盘上（备份-8）。
    return folderPlace(() => checkedFolder(folder, dataFolder));
  },
};
