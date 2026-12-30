import type { CardSeed } from "./build.ts";

/** 正在进行和已暂停的卡片：聚焦页上看得到的。 */
export const DOING: CardSeed[] = [
  {
    id: "launch", title: "新产品上线", made: 75, tags: ["工作", "重要", "团队"],
    about: "【分支多、有合并】一条任务流分成几路，最后合到一起；做完的收成“✓ 数字”",
    streams: [
      {
        id: "launch-main", title: "从设计到发布", about: "三路同时推进，全部做完才能发布",
        order: "l1>l2>l3, l3>l4>l7, l3>l5>l7, l3>l6>l8, l7>l9, l8>l9, l9>l10, l9>l11, l9>l12",
        tasks: [
          { id: "l1", title: "收集用户意见", log: "74 go; 68 done 一共 32 份" },
          { id: "l2", title: "确定第一版做什么", log: "67 go; 60 wait 两个方向定不下来; 57 go; 55 done 先做最常用的三个功能" },
          { id: "l3", title: "画出界面草图", log: "54 go; 44 done", pri: "high" },
          { id: "l4", title: "开发登录和账号", about: "手机号和邮箱两种都要能用，忘记密码可以找回", log: "43 go; 5 wait 短信服务要重新申请; 2 go 申请通过了", due: 1, pri: "high" },
          { id: "l5", title: "开发订单页面", about: "列表、详情、退款", log: "40 go", due: 5, pri: "high" },
          { id: "l6", title: "写帮助文档", log: "30 go; 12 wait 等界面定稿再截图", due: 9, pri: "low" },
          { id: "l7", title: "整体测试", due: 8, pri: "high" },
          { id: "l8", title: "请客服试读帮助文档" },
          { id: "l9", title: "发布", about: "选周二上午，避开周末", due: 14, pri: "high" },
          { id: "l10", title: "发公告" }, { id: "l11", title: "回访第一批用户" }, { id: "l12", title: "写总结", pri: "low" },
        ],
      },
      { id: "launch-ads", title: "宣传", tasks: [
        { id: "a1", title: "定宣传重点", log: "35 go; 30 done" }, { id: "a2", title: "拍演示视频", log: "20 go", due: 0, about: "一分钟以内，重点拍下单" }, { id: "a3", title: "联系三家媒体", due: 6 } ] },
      { id: "launch-price", title: "定价", tasks: [{ id: "p1", title: "看同类产品的价格", log: "50 go; 47 done" }, { id: "p2", title: "算成本", log: "46 go; 40 wait 财务还没给数据" }, { id: "p3", title: "确定价格", due: 4 }] },
    ],
  },
  {
    id: "house", title: "装修新房子", made: 140, tags: ["家里", "花钱", "重要", "长期", "团队"], about: "【任务流很多】可以试试左右切换任务流；标签也多，会收成“+数字”",
    streams: [
      { id: "house-water", title: "水电", tasks: [{ id: "h1", title: "画水电图", log: "138 go; 130 done" }, { id: "h2", title: "开槽布线", log: "128 go; 110 done" }, { id: "h3", title: "验收水电", log: "109 go; 108 wait 有两处漏水; 104 go; 102 done 重做后没问题了" }] },
      { id: "house-wall", title: "墙面和地面", tasks: [{ id: "h4", title: "贴瓷砖", log: "100 go; 80 done" }, { id: "h5", title: "刷墙", log: "78 go; 60 done" }, { id: "h6", title: "铺木地板", log: "20 go", due: -3, about: "先铺卧室，再铺客厅" }, { id: "h7", title: "装踢脚线" }] },
      { id: "house-kitchen", title: "厨房", tasks: [{ id: "h8", title: "量尺寸", log: "70 go; 69 done" }, { id: "h9", title: "定做橱柜", log: "65 go; 25 wait 厂家说要延期两周", due: -8, pri: "high" }, { id: "h10", title: "装油烟机和灶台", due: 12 }] },
      { id: "house-light", title: "灯具", tasks: [{ id: "h11", title: "选灯", log: "15 go", about: "客厅不要主灯", due: 2 }, { id: "h12", title: "安装" }] },
      { id: "house-sofa", title: "家具", tasks: [{ id: "h13", title: "试坐沙发", log: "10 go" }, { id: "h14", title: "下单", pri: "high" }, { id: "h15", title: "约送货时间" }] },
      { id: "house-old", title: "旧方案：找装修公司全包", archived: 135, tasks: [{ id: "h16", title: "比较三家报价", log: "139 go; 136 done 都超预算" }, { id: "h17", title: "签合同" }] },
    ],
  },
  {
    id: "thesis", title: "写毕业论文", made: 200, tags: ["学习", "重要", "长期"], about: "【反复停停走走】点开任务看状态记录，或在“过去”里回看",
    streams: [{ id: "thesis-main", title: "论文", tasks: [
      { id: "t1", title: "选题", log: "198 go; 190 wait 导师出差; 180 go; 172 done 定了：城市共享单车的使用规律" },
      { id: "t2", title: "读文献", log: "170 go; 150 wait 期末考试; 130 go; 120 wait 找不到两篇关键文章; 112 go; 95 done 一共读了 41 篇" },
      { id: "t3", title: "收集数据", log: "94 go; 85 done; 70 go 发现少了十月的数据; 62 done 补齐了" },
      { id: "t4", title: "写初稿", about: "先把每一章的要点写满，不改句子", log: "60 go; 33 wait 第三章写不下去; 26 go; 18 wait 感冒了; 14 go", due: 3, pri: "high" },
      { id: "t5", title: "导师修改意见", due: 15 }, { id: "t6", title: "定稿", due: 35 }, { id: "t7", title: "准备答辩", due: 50 } ] }],
  },
  {
    id: "run", title: "半程马拉松", made: 100, tags: ["健康", "长期"], about: "【几路同时进行】切换任务时，看两边的连线怎么变",
    streams: [
      { id: "run-train", title: "训练", order: "r1>r2>r4, r1>r3>r4, r4>r5", tasks: [{ id: "r1", title: "连续跑 5 公里", log: "98 go; 80 done" }, { id: "r2", title: "每周长跑一次", log: "79 go", about: "每次多跑 1 公里" }, { id: "r3", title: "练腿部力量", log: "75 go; 40 wait 膝盖疼; 28 go" }, { id: "r4", title: "跑完 15 公里", due: 21 }, { id: "r5", title: "参加比赛", due: 45, pri: "high" }] },
      { id: "run-gear", title: "装备", tasks: [{ id: "r6", title: "买跑鞋", log: "90 go; 88 done 大半码更舒服" }, { id: "r7", title: "试比赛穿的衣服", log: "6 go" }] },
    ],
  },
  {
    id: "english", title: "每天读英语", made: 60, tags: ["学习"], about: "【最简单的一张】只有一个任务，任务流也没有名称",
    streams: [{ id: "english-1", tasks: [{ id: "en1", title: "每天读 20 分钟", log: "60 go" }] }],
  },
  {
    id: "long", title: "这是一张名称特别特别长的卡片，用来看看文字放不下的时候会不会挤坏旁边的内容或者把按钮推到外面去", made: 30, tags: ["测试显示"],
    about: "【文字很长】说明也写得很长：第一句话先交代背景，第二句话再说要做什么，第三句话补充几个注意的地方，最后再啰嗦几句，看看超过两行之后是怎么收起来的，点进详情又是不是能看到全部。",
    streams: [{ id: "long-1", title: "名称同样很长的一条任务流，看看标题会不会换行或者被截断成省略号", tasks: [
      { id: "g1", title: "A very long English task title without any Chinese characters to test wrapping", log: "28 go; 20 done" },
      { id: "g2", title: "任务的名称也可以写得很长很长，长到一行肯定放不下，需要省略或者换行才行", about: "任务的说明同样很长：先做这个，再做那个，然后检查一遍，发现问题就回头改，改完再检查，直到没有问题为止。", log: "19 go 切换状态时写的原因也很长：因为前面的事情比预计提前做完了，所以这一步可以早点开始，顺便把后面的安排也调整一下", due: 11, pri: "high" },
      { id: "g3", title: "短" }, { id: "g4", title: "🎉 带表情的任务 🚀" } ] }],
  },
  {
    id: "party", title: "公司年会", made: 25, tags: ["工作", "团队"], about: "【马上到期】昨天、今天、明天、后天各有一个",
    streams: [{ id: "party-1", title: "筹备", order: "y1>y2, y1>y3, y1>y4, y1>y5>y6", tasks: [
      { id: "y1", title: "定场地", log: "24 go; 20 done" }, { id: "y2", title: "确认菜单", log: "10 go", due: -1 }, { id: "y3", title: "收集节目单", log: "9 go", due: 0, pri: "high" }, { id: "y4", title: "买奖品", log: "3 go", due: 1 }, { id: "y5", title: "写主持稿", log: "4 go; 1 wait 节目单还没定", due: 2 }, { id: "y6", title: "彩排", due: 3 } ] }],
  },
  {
    id: "trip", title: "夏天去新疆", made: 50, tags: ["旅行", "花钱"], about: "【整张卡片一起暂停过】更多操作里可以“一起恢复”",
    streams: [
      { id: "trip-plan", title: "路线", tasks: [{ id: "x1", title: "定日期", log: "49 go; 45 done" }, { id: "x2", title: "排每天的路线", log: "44 go; 16 batch 年底太忙，过了年再说" }, { id: "x3", title: "订酒店" }] },
      { id: "trip-money", title: "预算", tasks: [{ id: "x4", title: "估算花费", log: "40 go; 16 batch 年底太忙，过了年再说" }, { id: "x5", title: "每月存一笔" }] },
    ],
  },
  {
    id: "guitar", title: "学吉他", made: 160, tags: ["兴趣"], about: "【已暂停很久】",
    streams: [{ id: "guitar-1", title: "基础", tasks: [{ id: "u1", title: "学会换和弦", log: "158 go; 120 done" }, { id: "u2", title: "弹完第一首歌", log: "118 go; 90 wait 手指磨破了", about: "《小星星》" }, { id: "u3", title: "学扫弦", pri: "low" }] }],
  },
  {
    id: "lawsuit", title: "申请退还押金", made: 40, tags: ["家里", "花钱"], about: "【停着，而且逾期】", 
    streams: [{ id: "lawsuit-1", title: "和房东沟通", tasks: [{ id: "z1", title: "整理聊天记录和照片", log: "39 go; 36 done" }, { id: "z2", title: "等房东答复", log: "35 go; 30 wait 对方说在外地", due: -12, pri: "high" }, { id: "z3", title: "请居委会调解", due: 7 }] }],
  },
];
