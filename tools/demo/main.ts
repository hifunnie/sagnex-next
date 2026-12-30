import { countsOf, type RestorePreview, tagKey, type Workspace } from "../../packages/domain/src/index.ts";
import { makeBackup, readBackup } from "../../packages/server/src/backup/backup-file.ts";
import { buildDemo, type DemoSeed } from "./build.ts";
import { DOING } from "./doing.ts";
import { BIG, OTHER } from "./other.ts";

/**
 * 把各种场景的模拟数据加进正在运行的程序，原有的内容不变。
 * 走的是“从备份恢复”，所以加之前会自动备份，想去掉时恢复那份备份就行。
 */
const URL = "http://127.0.0.1:4320";

const SEED: DemoSeed = {
  tags: [["工作", "cerulean"], ["学习", "indigo"], ["家里", "amber"], ["健康", "emerald"], ["旅行", "pine"], ["兴趣", "ochre"], ["重要", "terracotta"], ["花钱", "slate"], ["长期", "emerald"], ["团队", "cerulean"], ["测试显示", "slate"], ["没用到的标签", "amber"]],
  cards: [...DOING, BIG, ...OTHER],
  links: [
    ["task l5", "task w3-0", "支付部分要一起设计"], ["task l9", "task w-end", "最好同一周发布"], ["task a2", "task w1-3", "视频放在新首页"], ["card launch", "card big"], ["stream launch-main", "stream big-1", "同一个团队"],
    ["task h13", "task c1"], ["card house", "card photos", "相册放在书房"],
    ["card house", "card lawsuit", "押金退回来可以买家具"], ["task h9", "task z2", "都在等别人"], ["stream house-sofa", "card lawsuit"],
    ["task x3", "task c3", "出发前买到"], ["card trip", "card run"], ["task t2", "task b3", "读文献的方法"], ["card english", "card thesis"],
    ["card driving", "card trip", "可以自己开车"], ["card job", "card launch"], ["card party", "card launch", "年会上演示新产品"],
  ],
  notes: [
    ["task l4", 41, "先做手机号登录"], ["task l4", 20, "找回密码的邮件会进垃圾箱，要换发件地址", 19], ["task l4", 6, "短信一条四分钱"], ["task l4", 2, "申请通过了，明天接上"], ["task l4", 0, "本地已经能收到短信"],
    ["task l5", 15, "退款要有二次确认"], ["card launch", 70, "目标：上线第一个月有 1000 人用"], ["stream launch-price", 38, "可以先免费三个月"],
    ["task h6", 5, "工人说地面不平，要先找平"], ["card house", 120, "总预算 20 万，不能再加"], ["stream house-kitchen", 24, "延期的话，让厂家赔一个水槽"],
    ["task t4", 32, "第三章换个角度：先写结论，再倒着写"], ["task t4", 13, "每天写 500 字就停", 10], ["task t2", 110, "图书馆可以从别的学校借"], ["card thesis", 199, "学校要求两万字以上"],
    ["task r3", 39, "医生说休息两周"], ["task r2", 7, "上周跑了 13 公里，最后两公里很累"], ["task en1", 30, "《小王子》英文版不难"], ["task en1", 3, "Finished chapter 9 today!"],
    ["task g2", 9, `这是一条很长的备注。${"写了很多字，用来看看小卡片和抽屉里会不会撑坏，能不能自己滚动。".repeat(8)}`], ["task g2", 8, "第一行\n第二行\n\n空一行之后的第四行"],
    ["task y3", 1, "还差销售部的节目"], ["task u2", 90, "过一阵再练"], ["task z2", 13, "打了三次电话都没接"], ["card empty", 7, "先买一台烤箱？"], ["task f2", 71, "有个软件可以自动找重复"], ["task j3", 262, "选了离家近的"], ["task w3-3", 4, "银行的测试账号下周才有"], ["task n1", 16, "妈妈主要用来视频"],
  ],
  filters: [
    ["工作里没做完的", { tagIds: ["tag-工作"], statuses: ["in_progress", "paused", "todo"] }],
    ["停着又逾期的", { statuses: ["paused"], due: "overdue" }],
    ["用到了已删除标签的筛选", { tagIds: ["tag-以前的标签"] }],
  ],
};

/** 两份合成一份。同名的标签用原来的。 */
function merge(old: Workspace, demo: Workspace): Workspace {
  const known = new Map(old.tags.map((tag) => [tagKey(tag.name), tag.id]));
  const idOf = new Map(demo.tags.map((tag) => [tag.id, known.get(tagKey(tag.name)) ?? tag.id]));
  const mapped = (id: string) => idOf.get(id) ?? id;
  const added: Workspace = {
    ...demo,
    tags: demo.tags.filter((tag) => mapped(tag.id) === tag.id),
    cardTags: demo.cardTags.map((row) => ({ ...row, tagId: mapped(row.tagId) })),
    savedFilters: demo.savedFilters.map((row) => ({ ...row, filter: { ...row.filter, tagIds: row.filter.tagIds.map(mapped) } })),
  };
  return Object.fromEntries(Object.entries(old).map(([name, rows]) => [name, [...rows, ...added[name as keyof Workspace]]])) as unknown as Workspace;
}

async function post<T>(path: string, body: string): Promise<T> {
  const res = await fetch(`${URL}/api/${path}`, { method: "POST", headers: { origin: URL, "content-type": "application/json" }, body });
  if (!res.ok) throw new Error(await res.text());
  return (await res.json()) as T;
}

const { workspace, settings } = readBackup(await (await fetch(`${URL}/api/backup`)).text());
const demo = buildDemo(SEED);
if (workspace.cards.some((card) => demo.cards.some(({ id }) => id === card.id))) throw new Error("模拟数据已经加过了。");
const text = makeBackup(merge(workspace, demo), settings, new Date().toISOString());
const { now, file, stamp } = await post<RestorePreview>("backup/check", text);
const { savedTo } = await post<{ savedTo: string }>(`backup/restore?stamp=${encodeURIComponent(stamp)}`, text);
console.log("原来：", now, "\n加了：", countsOf(demo), "\n现在：", file, `\n原来的内容备份在：${savedTo}`);
