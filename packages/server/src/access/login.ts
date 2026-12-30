/** 一次访问里，登录方式用得到的内容。 */
export interface Visit {
  /** 在这台机器上直接打开的，没有经过转发（部署-10） */
  local: boolean;
  header: (name: string) => string | undefined;
}

/** 能不能进来。不能时的原因直接给用户看，要写明怎么办。 */
export type Answer = { ok: true } | { ok: false; reason: string };
export type Check = (visit: Visit) => Answer | Promise<Answer>;

/** 部署时写的设置，没写的是 null。 */
export interface LoginSettings {
  address: URL | null;
  account: string | null;
}

/** 设置写得不对，程序不能启动。 */
export class SetupProblem extends Error {}

/**
 * 一种登录方式。只回答“能不能进来”，别的地方不用知道是哪一种。
 * 加一种：在这个文件夹写一个文件，登记到 index.ts，再加进 contract.test.ts。
 */
export interface LoginMethod {
  /** SAGNEX_LOGIN 里写的名称 */
  id: string;
  name: string;
  /** 核对这种方式要的设置，不对就抛出 SetupProblem。 */
  open: (settings: LoginSettings) => Check;
}

export const WELCOME: Answer = { ok: true };
export const refuse = (reason: string): Answer => ({ ok: false, reason });
