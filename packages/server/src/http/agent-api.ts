import { agentSpec, isAgentTool, SKILL, SKILL_HEADER, TOOLS_HEADER } from "@sagnex/domain/agent";
import { Hono } from "hono";
import { ZodError } from "zod";
import type { createAgentTools } from "../agent/index.ts";
import type { Logs } from "../logs/logs.ts";
import { timed } from "./log-api.ts";

interface AgentApiOptions {
  runTool: ReturnType<typeof createAgentTools>;
  changed: () => void;
  logs: Logs;
}

const OLD_SKILL =
  "这台电脑上的 sagnex skill 旧了，它的工具说明可能和实际不一样，以结果为准。请告诉用户：从商店装的，运行 shub update sagnex，再重新打开 agent；在 Sagnex 文件夹里用的，更新那个文件夹。更新后仍然提醒，说明商店还没有登记新版，可以先照常用。";
/** 记住提醒过哪些连接。太多时重新开始记，最多多提醒一次。 */
const MOST_TOLD = 1000;

/** 给 MCP 小程序用的，规则见 docs/05。session 是它这次连接的编号。 */
export function createAgentApi({ runTool, changed, logs }: AgentApiOptions): Hono {
  const api = new Hono();
  const spec = agentSpec();
  const told = new Set<string>();

  api.use(async (c, next) => {
    c.header(SKILL_HEADER, String(SKILL.revision));
    c.header(TOOLS_HEADER, spec.tag);
    await next();
  });

  api.get("/tools", (c) => c.json(spec));

  api.post("/:session/:tool", timed(logs, "agent"), async (c) => {
    const { session, tool } = c.req.param();
    // 没报版次的是 1.10.0 和更早的（接口-29）。
    const isOld = Number(c.req.header(SKILL_HEADER) ?? 1) < SKILL.revision;
    const why = (reason: string) => ({ error: isOld ? `${reason}${OLD_SKILL}` : reason });
    if (!isAgentTool(tool)) return c.json(why("没有这个工具。"), 404);
    const body: unknown = await c.req.json();
    try {
      const { changed: done, result } = runTool(`agent ${session}`, tool, body);
      if (done) changed();
      // 清单没有地方写提醒，留给下一次。
      if (!isOld || told.has(session) || Array.isArray(result)) return c.json(result);
      if (told.size >= MOST_TOLD) told.clear();
      told.add(session);
      return c.json({ ...result, notice: OLD_SKILL });
    } catch (error) {
      if (error instanceof ZodError) return c.json(why("提交的内容格式不对。"), 400);
      throw error;
    }
  });
  return api;
}
