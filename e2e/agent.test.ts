import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { expect } from "@playwright/test";
import { agentTools } from "@sagnex/domain/agent";
import { open } from "./card-page.ts";
import { test } from "./program.ts";

test.use({ seed: "detail" });

/** 像 agent 那样启动 MCP 小程序，连上正在运行的这一份。 */
async function connect(url: string) {
  const client = new Client({ name: "test", version: "1" });
  const env = { ...(process.env as Record<string, string>), SAGNEX_PORT: new URL(url).port };
  await client.connect(new StdioClientTransport({ command: "bash", args: ["packages/mcp/start.sh"], env }));
  const call = async (name: string, given: object = {}) => {
    const { content, isError } = await client.callTool({ name, arguments: { ...given } });
    return { failed: Boolean(isError), text: (content as { text: string }[])[0]!.text };
  };
  return { client, call };
}

test("接口-3 agent 改完，打开着的卡片马上更新；撤销后也一样", async ({ page, program }) => {
  await open(page, program);
  const { client, call } = await connect(program.url);
  const { tools } = await client.listTools();
  expect(tools.map((tool) => tool.name).toSorted()).toEqual([...Object.keys(agentTools), "connect"].toSorted());
  expect(client.getInstructions()).toContain("Sagnex");

  const made = await call("add_tasks", { cardId: "blog", streams: [{ title: "agent 的流", tasks: [{ title: "agent 加的任务" }] }] });
  expect(made.failed).toBe(false);
  const added = page.getByText("agent 加的任务").first();
  await expect(added).toBeVisible();
  expect(JSON.parse((await call("today")).text)).toHaveProperty("active");
  expect((await call("undo")).failed).toBe(false);
  await expect(added).toHaveCount(0);
  await client.close();
});

test("接口-1 接口-2 不合规则、填错、没在运行，都说明原因", async ({ program }) => {
  const { client, call } = await connect(program.url);
  expect(await call("get_card", { cardId: "没有" })).toEqual({ failed: true, text: "这张卡片已经不在了。" });
  expect((await call("get_card", { card: "blog" })).failed).toBe(true);
  await program.stop();
  const offline = await call("today");
  expect(offline.failed).toBe(true);
  expect(offline.text).toContain("npm start");
  await client.close();
});
