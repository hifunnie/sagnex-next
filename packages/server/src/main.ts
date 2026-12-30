import { fileURLToPath } from "node:url";
import { serve } from "@hono/node-server";
import { keepDailyBackups } from "./backup/daily.ts";
import { DATA_FOLDER } from "./data-folder.ts";
import { createApp } from "./http/app.ts";
import { buildOf } from "./http/pages.ts";
import { openStorage } from "./storage/database.ts";

// 固定只监听本机，不提供对外开放的设置。
const HOST = "127.0.0.1";
const PORT = Number(process.env["SAGNEX_PORT"] ?? 4320);

/** 启动不了时只说原因，不显示一大段程序内部的文字。 */
function stop(reason: string): never {
  console.error(`Sagnex 没有启动：${reason}`);
  process.exit(1);
}

const webRoot = fileURLToPath(new URL("../../web/dist", import.meta.url));
if (!buildOf(webRoot)) stop("还没有打包界面，请先运行 npm run build。");

/** 先打开数据库：需要升级时，在开始接受请求之前完成。 */
function open() {
  try {
    return openStorage(DATA_FOLDER);
  } catch (error) {
    return stop(error instanceof Error ? error.message : String(error));
  }
}
const storage = open();
const stopBackups = keepDailyBackups(storage);

const server = serve({ fetch: createApp({ storage, port: PORT, webRoot }).fetch, hostname: HOST, port: PORT }, () => {
  console.log(`Sagnex 已启动：http://${HOST}:${PORT}`);
});

server.on("error", (error: NodeJS.ErrnoException) => {
  stop(error.code === "EADDRINUSE" ? `端口 ${PORT} 已被占用，可能已经启动了一份。` : error.message);
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    stopBackups();
    server.close(() => {
      storage.db.close();
      process.exit(0);
    });
    // 打开的页面会一直连着等通知，要主动断开才能停下来。
    if ("closeAllConnections" in server) server.closeAllConnections();
  });
}
