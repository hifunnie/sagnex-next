import path from "node:path";

/** 每一块允许引用哪些块，对应《开发计划》第六节。 */
const ALLOWED = {
  domain: [],
  server: ["domain"],
  mcp: ["domain"],
  "web/design": ["domain"],
  "web/base": [],
  "web/ui": ["web/base", "web/design", "domain"],
  "web/data": ["web/base", "domain"],
  "web/gallery": ["web/ui", "web/design", "domain"],
  "web/features": ["web/base", "web/ui", "web/data", "web/design", "domain"],
  "web/app": ["web/base", "web/features", "web/gallery", "web/ui", "web/data", "web/design", "domain"],
};

const PACKAGES = path.resolve(import.meta.dirname, "../packages");
const WEB_SRC = path.join(PACKAGES, "web/src");
/** domain 只能用这些外部包，保证它是纯计算。 */
const DOMAIN_PACKAGES = new Set(["zod"]);

function zoneOf(file) {
  const [pkg, , folder, page] = path.relative(PACKAGES, file).split(path.sep);
  if (pkg !== "web") return { zone: pkg };
  const zone = `web/${folder}`;
  if (!(zone in ALLOWED)) return { zone: "web/app" };
  return zone === "web/features" ? { zone, page } : { zone };
}

function targetOf(source, file) {
  if (source.startsWith("@sagnex/")) return { zone: source.split("/")[1] };
  if (source.startsWith("@/")) return zoneOf(path.join(WEB_SRC, source.slice(2)));
  if (source.startsWith(".")) return zoneOf(path.resolve(path.dirname(file), source));
  return null;
}

function problem(source, file) {
  // 测试可以读设计文档，核对数值是否一致。
  if (source.endsWith(".md?raw") && file.endsWith(".test.ts")) return null;
  const from = zoneOf(file);
  const to = targetOf(source, file);
  if (!to) {
    const forbidden = from.zone === "domain" && !file.endsWith(".test.ts") && !DOMAIN_PACKAGES.has(source);
    return forbidden ? `domain 只做纯计算，不能引用 ${source}` : null;
  }
  if (from.zone === to.zone) {
    // shared 是几个页面都要用的操作，例如新建任务、卡片的“更多”。它自己不能引用页面。
    return from.page === to.page || to.page === "shared" ? null : `页面之间不能互相引用（${from.page} → ${to.page}）`;
  }
  return ALLOWED[from.zone]?.includes(to.zone) ? null : `${from.zone} 不能引用 ${to.zone}`;
}

export const boundaries = {
  meta: { type: "problem", schema: [] },
  create(context) {
    const check = (node) => {
      if (typeof node.source?.value !== "string") return;
      const message = problem(node.source.value, context.filename);
      if (message) context.report({ node: node.source, message });
    };
    return {
      ImportDeclaration: check,
      ImportExpression: check,
      ExportNamedDeclaration: check,
      ExportAllDeclaration: check,
    };
  },
};
