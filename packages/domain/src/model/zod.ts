import { z } from "zod";

// 不让它动态生成代码：页面的安全策略禁止这样做，数据量小也不需要。
z.config({ jitless: true });

export { z };
