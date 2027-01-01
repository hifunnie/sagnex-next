import { agentSpec, SKILL } from "@sagnex/domain/agent";
import { Refusal } from "@sagnex/domain";
import { beforeEach, expect, it } from "vitest";
import { z } from "zod";
import { testLogs } from "../testing.ts";
import { createAgentApi } from "./agent-api.ts";

/** 假的工具：写 list 给一份清单，写 refused 就拒绝，写 wrong 就是格式不对。 */
const runTool: Parameters<typeof createAgentApi>[0]["runTool"] = (_, __, body) => {
  const { way } = z.object({ way: z.enum(["fine", "refused", "list"]) }).parse(body);
  if (way === "refused") throw new Refusal("不符合规则。");
  return { changed: false, result: way === "list" ? ["甲", "乙"] : { done: true } };
};
let api: ReturnType<typeof createAgentApi>;
beforeEach(() => {
  api = createAgentApi({ runTool, changed: () => undefined, logs: testLogs() });
  api.onError((error, c) => c.json({ error: error.message }, 409));
});

/** revision 不写，就像 1.10.0 那样不报版次。 */
async function call(way: string, { revision, session = "a", tool = "today" }: { revision?: number; session?: string; tool?: string } = {}) {
  const headers = { "content-type": "application/json", ...(revision && { "sagnex-skill": String(revision) }) };
  const res = await api.request(`/${session}/${tool}`, { method: "POST", headers, body: JSON.stringify({ way }) });
  return { status: res.status, tag: res.headers.get("sagnex-tools"), body: (await res.json()) as { notice?: string; error?: string } };
}

it("接口-28 能拿到工具和说明；每次回答，包括被拒绝的，都带上它们的编号", async () => {
  const res = await api.request("/tools");
  expect([await res.json(), res.headers.get("sagnex-skill")]).toEqual([JSON.parse(JSON.stringify(agentSpec())), String(SKILL.revision)]);
  for (const way of ["fine", "refused", "wrong"]) expect((await call(way, { revision: SKILL.revision })).tag).toBe(agentSpec().tag);
});

it("接口-29 skill 旧了，一次连接提醒一次，不影响操作；一样新或更新的不提醒", async () => {
  // 清单原样给，提醒留到下一次。
  expect((await call("list")).body).toEqual(["甲", "乙"]);
  expect((await call("fine")).body).toMatchObject({ done: true, notice: expect.stringMatching(/shub update sagnex.*商店还没有登记新版/) as string });
  expect((await call("fine")).body).not.toHaveProperty("notice");
  expect((await call("fine", { session: "b", revision: SKILL.revision - 1 })).body).toHaveProperty("notice");
  for (const revision of [SKILL.revision, SKILL.revision + 1]) expect((await call("fine", { session: `c${revision}`, revision })).body).not.toHaveProperty("notice");
});

it("接口-30 skill 旧了又被拒绝时，说明要更新；不符合规则的照原来的说", async () => {
  expect(await call("wrong")).toMatchObject({ status: 400, body: { error: expect.stringMatching(/格式不对.*旧了/) as string } });
  expect(await call("fine", { tool: "gone" })).toMatchObject({ status: 404, body: { error: expect.stringMatching(/没有这个工具.*旧了/) as string } });
  expect(await call("refused")).toMatchObject({ status: 409, body: { error: "不符合规则。" } });
  expect((await call("wrong", { revision: SKILL.revision })).body.error).toBe("提交的内容格式不对。");
});
