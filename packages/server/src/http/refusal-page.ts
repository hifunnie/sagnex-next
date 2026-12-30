import { createHash } from "node:crypto";

// 还没确认是谁，所以不用界面里的任何文件，样子也写在这里。
const STYLE = "body{margin:0;min-height:100vh;display:grid;place-items:center;font:16px/1.7 system-ui,sans-serif}main{max-width:26em;padding:24px}h1{margin:0 0 8px;font-size:20px}p{margin:0}";

/** 安全响应头只放行这一段样式。 */
export const REFUSAL_STYLE = `'sha256-${createHash("sha256").update(STYLE).digest("base64")}'` as const;

const plain = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;");

/** 部署-7：不能进来时，写明原因和怎么办，不显示任何内容。 */
export const refusalPage = (reason: string) =>
  `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sagnex</title><style>${STYLE}</style></head><body><main><h1>打不开 Sagnex</h1><p>${plain(reason)}</p></main></body></html>`;
