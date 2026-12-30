import { EventEmitter } from "node:events";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { serve } from "@hono/node-server";
import { describeAccess, readAccess } from "./access/index.ts";
import { SetupProblem } from "./access/login.ts";
import { BackupKeeper } from "./backup/keeper.ts";
import { exportBackup } from "./backup/restore.ts";
import { openServiceStore } from "./backup/service-store.ts";
import { DATA_FOLDER } from "./data-folder.ts";
import { createApp } from "./http/app.ts";
import { buildOf } from "./http/pages.ts";
import { Logs } from "./logs/logs.ts";
import { openStorage } from "./storage/database.ts";

// 固定只监听本机，不提供对外开放的设置。
const HOST = "127.0.0.1";
/** 要人来改才能启动。自动启动看到它就不再重试（部署-19） */
const NEEDS_FIXING = 78;

/** 启动不了时只说原因，不显示一大段程序内部的文字。 */
function stop(reason: string, code = 1): never {
  console.error(`Sagnex 没有启动：${reason}`);
  process.exit(code);
}

const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string };
const logs = new Logs({ dataFolder: DATA_FOLDER, version });
// 程序照样停下，只是停之前记下原因。
process.on("uncaughtExceptionMonitor", (error) => logs.fault("crash", error));

const webRoot = fileURLToPath(new URL("../../web/dist", import.meta.url));
if (!buildOf(webRoot)) stop("还没有打包界面，请先运行 npm run build。", NEEDS_FIXING);

function whoCanOpen() {
  try {
    return readAccess(process.env);
  } catch (error) {
    if (error instanceof SetupProblem) return stop(`${error.message}。`, NEEDS_FIXING);
    throw error;
  }
}
const access = whoCanOpen();

/** 先打开数据库：需要升级时，在开始接受请求之前完成。 */
function open() {
  try {
    return openStorage(DATA_FOLDER);
  } catch (error) {
    logs.fault("start", error);
    return stop(error instanceof Error ? error.message : String(error));
  }
}
const storage = open();
const changes = new EventEmitter().setMaxListeners(0);
const keeper = new BackupKeeper({
  store: openServiceStore(DATA_FOLDER),
  dataFolder: DATA_FOLDER,
  makeBackup: () => exportBackup(storage),
  onChange: () => void changes.emit("services"),
  logs,
});

/** 占到端口以后才开始自动备份，不然不小心启动第二份时会重复。 */
let stopServices: () => void = () => undefined;
const server = serve({ fetch: createApp({ storage, keeper, changes, access, logs, webRoot }).fetch, hostname: HOST, port: access.port }, () => {
  logs.started();
  stopServices = keeper.start();
  console.log(describeAccess(access));
});

server.on("error", (error: NodeJS.ErrnoException) => {
  stop(error.code === "EADDRINUSE" ? `端口 ${access.port} 已被占用，可能已经启动了一份。` : error.message);
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    stopServices();
    logs.stopped();
    server.close(() => {
      storage.db.close();
      process.exit(0);
    });
    // 打开的页面会一直连着等通知，要主动断开才能停下来。
    if ("closeAllConnections" in server) server.closeAllConnections();
  });
}
