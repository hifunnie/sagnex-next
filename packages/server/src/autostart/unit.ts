export interface UnitOptions {
  /** 程序所在的文件夹 */
  root: string;
  /** 用哪个 node，要写完整位置：自动启动时找不到 nvm 装的 */
  node: string;
  /** 部署的设置写在哪个文件里 */
  settings: string;
}

/** systemd 的写法：% 有特别的意思，要写两个；有空格时要加引号。 */
const quoted = (text: string) => `"${text.replaceAll("\\", "\\\\").replaceAll('"', '\\"').replaceAll("%", "%%")}"`;
const escaped = (text: string) => text.replaceAll("%", "%%");

/** 部署-19、部署-20：自动启动的设置。用自己的账户运行；78 是“设置写错了”，不再重试。 */
export const unitText = ({ root, node, settings }: UnitOptions) => `[Unit]
Description=Sagnex
StartLimitIntervalSec=300
StartLimitBurst=5

[Service]
WorkingDirectory=${escaped(root)}
EnvironmentFile=-${escaped(settings)}
ExecStart=${quoted(node)} packages/server/src/main.ts
Restart=on-failure
RestartSec=3
RestartPreventExitStatus=78
UMask=0077
NoNewPrivileges=true

[Install]
WantedBy=default.target
`;

/** 设置文件一开始的样子：全部不起作用，等用户自己写。 */
export const SETTINGS_TEMPLATE = `# Sagnex 的部署设置。去掉行首的 # 才起作用，改完要重新启动。说明见 docs/10-部署步骤.md

# 从私人网络打开时，下面三项都要写
#SAGNEX_LOGIN=tailscale
#SAGNEX_ADDRESS=https://plan.example.ts.net
#SAGNEX_ACCOUNT=

# 时区，要和你平时用的一致
#TZ=Asia/Taipei
`;
