import { type LoginMethod, refuse, SetupProblem, WELCOME } from "./login.ts";

/** 仅本机：只有这台电脑能打开。 */
export const localLogin: LoginMethod = {
  id: "local",
  name: "仅本机",
  open: ({ address }) => {
    if (address) throw new SetupProblem("写了 SAGNEX_ADDRESS，但登录方式是“仅本机”，从那个地址打不开。要用私人网络，请把 SAGNEX_LOGIN 写成 tailscale");
    return ({ local }) => (local ? WELCOME : refuse("这份 Sagnex 只能在它所在的电脑上打开。"));
  },
};
