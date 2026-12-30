import type { ServiceKindInfo, ServiceReason } from "@sagnex/domain";

/** 还没存完的文件先加上这个结尾，存完再改名，这样半个文件不会冒充备份。 */
export const PART = ".part";

export interface StoredFile {
  name: string;
  /** 对方没说大小时为 null */
  bytes: number | null;
}

/** 存放备份的一个位置。每种服务只要做到这四个动作（备份-4）。 */
export interface Place {
  /** 要么完整存好，要么像没存过。已经有同名的就换掉 */
  put: (name: string, content: Buffer, signal: AbortSignal) => Promise<void>;
  /** 这个位置里的文件，不看下一层文件夹。位置还没有建时，是空的 */
  list: (signal: AbortSignal) => Promise<StoredFile[]>;
  get: (name: string, signal: AbortSignal) => Promise<Buffer>;
  /** 本来就没有，也算成功 */
  remove: (name: string, signal: AbortSignal) => Promise<void>;
}

export type Values = Readonly<Record<string, string>>;

export interface ServiceKind extends ServiceKindInfo {
  /** 一句话说清存在哪里，显示在设置里，所以不能带账号和密码。填的内容不对时也不能出错 */
  placeOf: (values: Values) => string;
  /** 用填好的内容打开。填得明显不对时抛出 ServiceProblem。dataFolder 是 Sagnex 自己的数据文件夹 */
  open: (values: Values, dataFolder: string) => Place;
}

/** 动作没有成功。message 直接显示给用户，所以不能带上密码（备份-27）。 */
export class ServiceProblem extends Error {
  readonly reason: ServiceReason;
  constructor(reason: ServiceReason, message: string, options?: ErrorOptions) {
    super(message, options);
    this.reason = reason;
  }
}
