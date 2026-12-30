import type { FocalTaskInfo, FocusCardProps, NoteInfo, OverviewCardProps, TagInfo, TaskNodeProps } from "@/ui";

/** 样式总览用的示例，日期固定，这样每次看到的都一样。 */
export const TODAY = "2026-12-30";

const tag = (name: string, color: TagInfo["color"]): TagInfo => ({ id: name, name, color });
export const TAGS = {
  study: tag("学习", "cerulean"),
  life: tag("生活", "emerald"),
  work: tag("工作", "indigo"),
  make: tag("创作", "amber"),
  health: tag("健康", "pine"),
  trip: tag("出行", "ochre"),
};

type FocusSample = Omit<FocusCardProps, "streamAt" | "taskAt" | "task" | "notes" | "today" | `on${string}`> & {
  streams: number;
  tasks: FocalTaskInfo[];
};

export const FOCUS: FocusSample[] = [
  {
    title: "搭建个人博客",
    status: "in_progress",
    done: 5,
    total: 10,
    highPriority: true,
    tags: [TAGS.study, TAGS.make],
    stream: { title: "开发上线", status: "in_progress" },
    streams: 2,
    tasks: [
      { id: "b4", title: "写文章页模板", status: "in_progress", priority: "high", due: "2027-01-08", description: "标题、正文、上一篇和下一篇", reason: "首页定稿了，可以开始" },
      { id: "b5", title: "接上评论功能", status: "paused", priority: "normal", due: null, description: "先比较两种现成的", reason: "两个方案都不满意，再看看" },
    ],
    before: [{ id: "b2", title: "设计首页", status: "done" }],
    after: [{ id: "b6", title: "整体测试", status: "todo" }],
  },
  {
    title: "搬家整理",
    status: "paused",
    done: 2,
    total: 5,
    highPriority: true,
    tags: [TAGS.life],
    stream: { title: "打包搬运", status: "paused" },
    streams: 1,
    tasks: [{ id: "m3", title: "联系搬家公司", status: "paused", priority: "high", due: "2026-12-28", description: "问三家，比较价格和时间", reason: "等房东确认退租时间" }],
    before: [
      { id: "m1", title: "清理不要的东西", status: "done" },
      { id: "m2", title: "打包书籍", status: "done" },
    ],
    after: [
      { id: "m4", title: "搬过去", status: "todo" },
      { id: "m5", title: "退旧房子", status: "todo" },
      { id: "m6", title: "改收货地址", status: "todo" },
      { id: "m7", title: "办新的宽带", status: "todo" },
    ],
  },
];

type OverviewSample = Omit<OverviewCardProps, "menu" | `on${string}`>;

export const OVERVIEW: OverviewSample[] = [
  {
    title: "搭建个人博客",
    about: "用周末把自己的博客做出来，先上线再慢慢改。内容以读书笔记和踩坑记录为主。",
    status: "in_progress",
    priority: "high",
    tags: [TAGS.study, TAGS.make],
    done: 5,
    total: 10,
    streams: 2,
    links: 4,
    news: { text: "12-28 动过", tone: "plain" },
  },
  {
    title: "搬家整理",
    about: "租约一月中旬到期，东西尽量少带。",
    status: "paused",
    priority: "high",
    tags: [TAGS.life],
    done: 2,
    total: 5,
    streams: 1,
    links: 2,
    news: { text: "1 个任务逾期", tone: "danger" },
  },
  {
    title: "学英语",
    about: "每天半小时，先把阅读补上来。",
    status: "todo",
    priority: null,
    tags: [TAGS.study],
    done: 0,
    total: 1,
    streams: 1,
    links: 1,
    news: { text: "12-08 动过", tone: "plain" },
  },
  {
    title: "读完今年的书单",
    about: "",
    status: "done",
    priority: null,
    tags: [TAGS.study, TAGS.life, TAGS.make, TAGS.health, TAGS.trip, TAGS.work],
    done: 4,
    total: 4,
    streams: 1,
    links: 0,
    news: { text: "12-20 动过", tone: "plain" },
  },
  {
    title: "学做手冲咖啡",
    about: "想学，还没想好从哪里开始。",
    status: "empty",
    priority: null,
    tags: [TAGS.life],
    done: 0,
    total: 0,
    streams: 0,
    links: 0,
    news: { text: "12-20 动过", tone: "plain" },
  },
  {
    title: "整理旧照片",
    about: "手机和旧电脑里的照片统一归档。",
    status: "done",
    archived: true,
    priority: null,
    tags: [TAGS.life],
    done: 3,
    total: 3,
    streams: 1,
    links: 0,
    news: { text: "11-29 动过", tone: "plain" },
  },
];

export const NODES: TaskNodeProps["task"][] = [
  { id: "n1", title: "英语阅读", status: "todo", priority: "normal", due: "2027-01-04", description: null, reason: null, notes: 0, links: 0 },
  { id: "n2", title: "写文章页模板", status: "in_progress", priority: "high", due: "2027-01-08", description: "标题、正文、上一篇", reason: "首页定稿了，可以开始", notes: 2, links: 1 },
  { id: "n3", title: "联系搬家公司", status: "paused", priority: "high", due: "2026-12-28", description: "先问三家，比较价格和时间", reason: "等房东确认退租时间", notes: 0, links: 0 },
  { id: "n4", title: "设计首页", status: "done", priority: "normal", due: null, description: "先做最简单的一版", reason: null, notes: 1, links: 0 },
];

export const NOTES: NoteInfo[] = [
  { id: "a", content: "模板先做最简单的，目录和评论以后再加。", createdAt: "2026-12-28T12:20:00.000Z", updatedAt: "2026-12-29T01:00:00.000Z" },
  { id: "b", content: "参考的几个博客都把日期放在标题下面。", createdAt: "2026-12-20T02:05:00.000Z", updatedAt: null },
];
