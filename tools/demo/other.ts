import type { CardSeed } from "./build.ts";

/** 聚焦页上看不到的：没开始、做完、空的、已归档。在“全部”和“过去”里看。 */
export const OTHER: CardSeed[] = [
  {
    id: "books", title: "明年的读书单", made: 20, tags: ["学习", "兴趣"], about: "【还没开始】所有任务都是待开始",
    streams: [{ id: "books-1", title: "小说", tasks: [{ id: "b1", title: "《三体》" }, { id: "b2", title: "《活着》" }] }, { id: "books-2", title: "工具书", tasks: [{ id: "b3", title: "《如何阅读一本书》", due: 40 }] }],
  },
  {
    id: "camera", title: "买一台相机", made: 12, tags: ["兴趣", "花钱"], about: "【没开始，但快到期】",
    streams: [{ id: "camera-1", tasks: [{ id: "c1", title: "看评测", due: 2, pri: "low" }, { id: "c2", title: "去店里试手感", due: 10 }, { id: "c3", title: "等打折", pri: "low" }] }],
  },
  {
    id: "photos", title: "整理十年的照片", made: 90, tags: ["家里"], about: "【全部做完】详情里默认收起，点“显示已完成”展开",
    streams: [{ id: "photos-1", title: "整理", tasks: [{ id: "f1", title: "从旧手机导出", log: "88 go; 85 done" }, { id: "f2", title: "删掉重复的", log: "84 go; 70 done 删了四千多张" }, { id: "f3", title: "按年份分类", log: "69 go; 52 done" }, { id: "f4", title: "冲洗一本相册", log: "51 go; 42 done" }] }],
  },
  {
    id: "driving", title: "考驾照", made: 300, tags: ["长期"], about: "【很早以前做完】在“过去”里选“全部”才看得到开头",
    streams: [{ id: "driving-1", title: "四个科目", tasks: [{ id: "d1", title: "科目一", log: "298 go; 280 done 98 分" }, { id: "d2", title: "科目二", log: "270 go; 245 wait 挂了一次; 235 go; 220 done" }, { id: "d3", title: "科目三", log: "215 go; 195 done" }, { id: "d4", title: "科目四", log: "194 go; 188 done" }] }],
  },
  {
    id: "mixed", title: "周末做的小事", made: 45, tags: ["家里", "兴趣"], about: "【有做完的、没开始的，但没有正在做的】",
    streams: [{ id: "mixed-1", title: "阳台种菜", tasks: [{ id: "m1", title: "买土和花盆", log: "44 go; 43 done" }, { id: "m2", title: "种番茄", log: "42 go; 41 done" }, { id: "m3", title: "搭架子", due: 18 }] }, { id: "mixed-2", title: "修自行车", tasks: [{ id: "m4", title: "补胎", log: "15 go; 15 done" }] }],
  },
  { id: "empty", title: "想学做面包", made: 8, tags: ["兴趣"], about: "【空卡片】还没有任务，可以试试“添加第一个任务”和删除" },
  { id: "blank", title: "随手记一个想法", made: 2 },
  {
    id: "hollow", title: "给爸妈换手机", made: 18, tags: ["家里", "花钱"], about: "【有一条空的任务流】",
    streams: [{ id: "hollow-1", title: "选型号", tasks: [{ id: "n1", title: "问问他们常用什么", log: "17 go", about: "字要大，电池要耐用" }] }, { id: "hollow-2", title: "教他们用", tasks: [] }],
  },
  {
    id: "job", title: "找新工作", made: 380, archived: 210, tags: ["工作", "重要"], about: "【已归档】只能看，不能改，可以恢复",
    streams: [{ id: "job-1", title: "投简历", tasks: [{ id: "j1", title: "改简历", log: "378 go; 365 done" }, { id: "j2", title: "投 20 家公司", log: "364 go; 320 done 回复了 6 家" }, { id: "j3", title: "面试", log: "318 go; 300 wait 过年; 285 go; 260 done 拿到两个" }, { id: "j4", title: "办入职", log: "255 go; 240 done" }] }],
  },
  {
    id: "shop", title: "开网店", made: 250, archived: 150, tags: ["花钱"], about: "【没做完就归档】里面还有没完成的任务，不会算进快到期",
    streams: [{ id: "shop-1", title: "准备", tasks: [{ id: "s1", title: "找货源", log: "248 go; 230 done" }, { id: "s2", title: "拍商品照片", log: "228 go; 200 wait 没有时间", due: -160 }, { id: "s3", title: "上架" }] }],
  },
];

/** 一张大卡片，看任务很多时的样子：五路，每路八步。 */
const PARTS = ["账号", "首页", "搜索", "支付", "通知"];
const STEPS = ["写清楚要求", "画草图", "评审", "开发", "自己测一遍", "修问题", "验收", "写说明"];

/** 每一路做到第几步：前面的都做完，正好这一步在做，后面的没开始。 */
const REACHED = [8, 5, 4, 3, 1];

export const BIG: CardSeed = {
  id: "big", title: "公司网站改版", made: 110, tags: ["工作", "团队", "长期"], about: "【任务很多】一条任务流里有 42 个任务，五路并行",
  streams: [{
    id: "big-1", title: "五个部分", about: "可以左右滚动",
    order: PARTS.map((_, part) => ["w-start", ...STEPS.map((_, step) => `w${part}-${step}`), "w-end"].join(">")).join(", "),
    tasks: [
      { id: "w-start", title: "开启动会", log: "109 go; 108 done" },
      ...PARTS.flatMap((part, p) => STEPS.map((step, s) => {
        const reached = REACHED[p] ?? 0;
        const begin = 106 - s * 12 - p;
        const log = s < reached ? `${begin} go; ${begin - 9} done` : `${begin} go`;
        return { id: `w${p}-${s}`, title: `${part}：${step}`, ...(s <= reached && { log }), ...(s === reached && { due: 4 + p * 3 }) };
      })),
      { id: "w-end", title: "新网站上线", due: 60, pri: "high" as const },
    ],
  }],
};
