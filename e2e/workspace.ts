import type { Priority, Scope, StatusEvent, Task, TaskStatus, Workspace } from "@sagnex/domain";

/** 浏览器测试用的数据，日期都以这一天为准。 */
export const NOW = "2026-12-30T04:00:00.000Z";
const T0 = "2026-12-01T01:00:00.000Z";
const made = { createdAt: T0, updatedAt: T0, rev: 1 };

interface TaskSeed {
  id: string;
  title: string;
  about?: string;
  status: TaskStatus;
  reason?: string;
  due?: string;
  priority?: Priority;
  /** 最近一次变化在几号，默认 2 号 */
  day?: number;
}

const momentOf = (day = 2) => `2026-12-${String(day).padStart(2, "0")}T02:00:00.000Z`;

function addTasks(ws: Workspace, streamId: string, seeds: readonly TaskSeed[], links: readonly string[] = []) {
  for (const { id, title, about = null, status, reason = null, due = null, priority = "normal", day } of seeds) {
    const occurredAt = momentOf(day);
    const task: Task = { ...made, id, streamId, title, description: about, status, priority, dueAt: due, completedAt: status === "done" ? occurredAt : null };
    const event: StatusEvent = { id: `e-${id}`, taskId: id, seq: 1, fromStatus: "todo", toStatus: status, desc: reason, occurredAt, batchId: null, rev: 1 };
    ws.tasks.push(task);
    if (status !== "todo") ws.statusEvents.push(event);
  }
  for (const link of links) {
    const [fromTaskId = "", toTaskId = ""] = link.split(" ");
    ws.hardLinks.push({ fromTaskId, toTaskId, description: null, createdAt: T0 });
  }
}

export const emptyWorkspace = (): Workspace => ({ cards: [], streams: [], tasks: [], statusEvents: [], hardLinks: [], softLinks: [], notes: [], tags: [], cardTags: [], savedFilters: [] });

export function focusWorkspace(): Workspace {
  const ws = emptyWorkspace();
  const card = (id: string, title: string, archived = false) => ws.cards.push({ ...made, id, title, description: null, archivedAt: archived ? NOW : null });
  const stream = (id: string, cardId: string, title: string | null) => ws.streams.push({ ...made, id, cardId, title, description: null, archivedAt: null });
  for (const [id, title] of [["blog", "搭建个人博客"], ["move", "搬家整理"], ["trip", "春节去云南"], ["read", "读书计划"]] as const) card(id, title);
  card("old", "换新手机", true);
  stream("dev", "blog", "开发上线");
  stream("write", "blog", null);
  stream("pack", "move", "打包搬运");
  stream("plan", "trip", "行程");
  stream("books", "read", "书单");
  stream("phone", "old", "挑选");

  addTasks(
    ws,
    "dev",
    [
      { id: "home", title: "设计首页", status: "done" },
      { id: "page", title: "写文章页模板", about: "标题、正文、上一篇", status: "in_progress", priority: "high", due: "2027-01-08", reason: "首页定稿了，可以开始", day: 5 },
      { id: "talk", title: "接上评论功能", about: "先比较两种现成的", status: "paused", reason: "两个方案都不满意", day: 4 },
      { id: "test", title: "整体测试", status: "todo" },
      { id: "seo", title: "提交收录", status: "todo" },
      { id: "feed", title: "加上订阅", status: "todo", due: "2026-12-31" },
    ],
    ["home page", "page talk", "page test", "page seo", "page feed"],
  );
  addTasks(ws, "write", [{ id: "post", title: "写第一篇", status: "in_progress", priority: "high", day: 3 }]);
  addTasks(
    ws,
    "pack",
    [
      { id: "call", title: "联系搬家公司", status: "paused", due: "2026-12-28", reason: "等房东确认", day: 6 },
      { id: "go", title: "搬过去", status: "todo" },
    ],
    ["call go"],
  );
  addTasks(ws, "plan", [{ id: "ticket", title: "订往返机票", status: "in_progress", due: "2027-01-20", day: 8 }]);
  addTasks(ws, "books", [{ id: "book", title: "读《百年孤独》", status: "todo", due: "2027-01-02" }]);
  addTasks(ws, "phone", [{ id: "pick", title: "选型号", status: "in_progress", due: "2026-12-20" }]);

  ws.tags.push({ ...made, id: "study", name: "学习", color: "cerulean" });
  ws.cardTags.push({ cardId: "blog", tagId: "study", createdAt: T0 });
  ws.notes.push(
    { id: "n1", targetType: "task", targetId: "page", content: "目录以后再加", createdAt: "2026-12-05T03:00:00.000Z", updatedAt: null, rev: 1 },
    { id: "n2", targetType: "task", targetId: "page", content: "先做最简单的", createdAt: "2026-12-05T04:00:00.000Z", updatedAt: "2026-12-06T04:00:00.000Z", rev: 2 },
  );
  return ws;
}

/** 详情页用的：在上面的基础上，每种任务流各有一条。 */
export function detailWorkspace(): Workspace {
  const ws = focusWorkspace();
  const stream = (id: string, title: string, archived = false) =>
    ws.streams.push({ ...made, id, cardId: "blog", title, description: null, archivedAt: archived ? T0 : null });
  stream("domain", "买域名");
  stream("spread", "推广");
  stream("old-plan", "旧方案", true);
  // logo、home 连在一起；font 在中间，前后都没做完。
  addTasks(
    ws,
    "dev",
    [
      { id: "logo", title: "画标志", status: "done" },
      { id: "font", title: "选字体", status: "done" },
    ],
    ["logo home", "page font", "font test"],
  );
  addTasks(ws, "domain", [{ id: "buy", title: "比较价格", status: "done" }]);
  addTasks(ws, "old-plan", [{ id: "wiki", title: "试用现成的", status: "todo" }]);
  const link = (id: string, fromType: Scope, fromId: string, toType: Scope, toId: string, description: string | null = null) =>
    ws.softLinks.push({ ...made, id, fromType, fromId, toType, toId, description });
  link("l1", "task", "page", "task", "book", "写书评");
  link("l2", "card", "blog", "card", "trip");
  ws.notes.push({ id: "n3", targetType: "stream", targetId: "spread", content: "先想想", createdAt: T0, updatedAt: null, rev: 1 });
  ws.streams.find((row) => row.id === "dev")!.description = "先能用，再好看";
  return ws;
}
