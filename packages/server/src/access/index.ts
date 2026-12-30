import { localLogin } from "./local.ts";
import { type Check, type LoginMethod, SetupProblem } from "./login.ts";
import { tailscaleLogin } from "./tailscale.ts";

export const LOGIN_METHODS: readonly LoginMethod[] = [localLogin, tailscaleLogin];

/** 谁能从哪里打开。 */
export interface Access {
  port: number;
  /** 从别的设备打开的地址，只有本机时为 null */
  address: URL | null;
  /** 登录方式的名称 */
  login: string;
  check: Check;
}

type Settings = Readonly<Record<string, string | undefined>>;

const DEFAULT_PORT = 4320;
const LAST_PORT = 65_535;

function portOf(text: string | undefined): number {
  const port = Number(text ?? DEFAULT_PORT);
  if (!Number.isInteger(port) || port < 1 || port > LAST_PORT) throw new SetupProblem(`SAGNEX_PORT 要写 1 到 ${LAST_PORT} 的数字`);
  return port;
}

/** 部署-2：只写到域名，必须加密。 */
function addressOf(text: string | undefined): URL | null {
  if (!text) return null;
  const url = URL.parse(text);
  if (url?.protocol !== "https:" || url.href !== `${url.origin}/`) {
    throw new SetupProblem("SAGNEX_ADDRESS 要以 https:// 开头，只写到域名，例如 https://plan.example.ts.net");
  }
  return url;
}

/** 部署-15：时区写错时，系统会悄悄用世界标准时间，所以先核对。 */
function checkTimeZone(zone: string | undefined): void {
  if (!zone) return;
  try {
    new Intl.DateTimeFormat("zh-CN", { timeZone: zone });
  } catch {
    throw new SetupProblem(`不认识 TZ 写的时区“${zone}”，要写成 Asia/Taipei 这样`);
  }
}

/** 从部署的设置得出谁能打开。写错或缺少时抛出 SetupProblem，不换成更松的（部署-5）。 */
export function readAccess(settings: Settings): Access {
  checkTimeZone(settings["TZ"]);
  const id = settings["SAGNEX_LOGIN"] || localLogin.id;
  const method = LOGIN_METHODS.find((one) => one.id === id);
  if (!method) throw new SetupProblem(`不认识 SAGNEX_LOGIN 写的“${id}”，可以写：${LOGIN_METHODS.map((one) => `${one.id}（${one.name}）`).join("、")}`);
  const address = addressOf(settings["SAGNEX_ADDRESS"]);
  const check = method.open({ address, account: settings["SAGNEX_ACCOUNT"]?.trim() || null });
  return { port: portOf(settings["SAGNEX_PORT"]), address, login: method.name, check };
}

/** 部署-14：启动后写明从哪里打开、怎么登录、按哪个时区。不写账号。 */
export function describeAccess({ port, address, login }: Access): string {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const lines = [`Sagnex 已启动：http://127.0.0.1:${port}`, ...(address ? [`从别的设备打开：${address.origin}`] : []), `登录方式：${login}，时区：${zone}`];
  return lines.join("\n");
}
