import { fileURLToPath } from "node:url";
import { serve } from "@hono/node-server";
import { createApp } from "./http/app.ts";

// 固定只监听本机，不提供对外开放的设置。
const HOST = "127.0.0.1";
const PORT = Number(process.env["SAGNEX_PORT"] ?? 4320);

const webRoot = fileURLToPath(new URL("../../web/dist", import.meta.url));
const server = serve({ fetch: createApp({ port: PORT, webRoot }).fetch, hostname: HOST, port: PORT }, () => {
  console.log(`Sagnex 已启动：http://${HOST}:${PORT}`);
});

server.on("error", (error: NodeJS.ErrnoException) => {
  console.error(error.code === "EADDRINUSE" ? `端口 ${PORT} 已被占用，可能已经启动了一份。` : error);
  process.exit(1);
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    server.close(() => process.exit(0));
    if ("closeAllConnections" in server) server.closeAllConnections();
  });
}
