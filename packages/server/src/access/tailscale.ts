import { type LoginMethod, refuse, SetupProblem, WELCOME } from "./login.ts";

/**
 * 私人网络：Tailscale 转进来时附上对方的账号，并去掉别人自己写的同名内容。
 * 程序只监听本机，外面的人绕不过它，所以这个账号可以相信。
 */
export const tailscaleLogin: LoginMethod = {
  id: "tailscale",
  name: "私人网络",
  open: ({ address, account }) => {
    if (!address) throw new SetupProblem("用私人网络时，要在 SAGNEX_ADDRESS 写明从别的设备打开的地址，例如 https://plan.example.ts.net");
    if (!account) throw new SetupProblem("用私人网络时，要在 SAGNEX_ACCOUNT 写明你登录 Tailscale 的账号");
    const own = account.toLowerCase();
    return ({ local, header }) => {
      if (local) return WELCOME;
      const visitor = header("tailscale-user-login");
      if (!visitor) return refuse("没有认出你的账号。请确认这台设备登录了你自己的 Tailscale 账号，再重新打开。");
      return visitor.toLowerCase() === own ? WELCOME : refuse("这台设备登录的不是你设置的账号。请在 Tailscale 里换成自己的账号，再重新打开。");
    };
  },
};
