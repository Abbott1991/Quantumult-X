# Quantumult-X
Quantumult X 自用仓库（原 `qx-scripts` 已并入本仓库），按用途分目录存放；QX 配置里直接引用 raw 链接即可，不用每次往手机传文件。
## 目录结构
```
Quantumult-X/
├── README.md                    # 仓库说明
├── rules/                       # 分流规则（filter_remote）
│   ├── Claude.list              # Claude / Anthropic 相关域名分流
│   ├── Grok.list                # Grok / xAI 及 X/Twitter 相关域名分流
│   └── openai.list              # OpenAI / ChatGPT 相关域名分流
├── rewrite/                     # 重写规则（rewrite_remote）
│   ├── Google.snippet           # Google 搜索重定向到 .com 域名
│   └── Cubox_crack.snippet      # Cubox 恢复购买解锁 VIP
├── scripts/                     # QX 脚本（抓包 / 定时任务）
│   ├── aliyun/
│   │   └── aliyun_sign_qx.js    # 阿里云盘每日签到
│   ├── jd/
│   │   ├── jd_cookie_capture.js # 京东 Cookie 自动抓取
│   │   ├── jd_daily_qx.js       # 京东每日签到
│   │   └── jd_cookie_upload.js  # 京东 Cookie 补传青龙（公开版，地址固定为家里青龙，Token 读 QX 本地偏好 jd_ql_token）
│   └── quark/
│       ├── quark_v5.js          # 夸克抓参数（公开版未填青龙 Token）
│       ├── quark_show.js        # 查看已保存的夸克参数
│       └── quark_sign_qx.js     # 夸克 QX 本地签到
├── nodes/                       # 节点订阅（当前 QX 配置未引用）
│   ├── VPN                      # 旧版节点订阅文件（Base64，含节点信息）
│   └── sub                      # 旧版节点订阅文件（Base64，含节点信息）
├── config/                      # 配置文件
│   ├── QX-latest.conf           # 最新公开版 QX 配置（已移除节点订阅和 p12）
│   └── lanren                   # 旧版 QX 配置（含节点订阅，当前 QX 配置未引用）
├── docs/                        # 资料
│   ├── README.md                # 资料目录说明
│   └── 左耳朵/                  # 左耳朵（迁移自 haoel.github.io）
│       ├── README.md
│       ├── _config.yml
│       ├── images/
│       ├── scripts/
│       └── .github/workflows/shellcheck.yml
└── tools/                       # 工具
    ├── README.md                # 工具目录说明
    └── ClashVerge/              # Clash Verge 全局扩展脚本（合并自 ClashVergeGlobalScript）
        ├── GlobalScript.js      # 全局扩展脚本
        ├── GlobalScript 带教程注释版.js # 带教程注释的版本
        ├── README.md            # Clash Verge 安装与配置教程
        └── images/              # 教程配图
```
## QX 最新配置
`config/QX-latest.conf`：已移除 `[server_remote]` 节点订阅和 `[mitm]` 的 `passphrase` / `p12` 证书信息。使用前请自行添加节点订阅，并在 QX 中生成并安装 MITM 证书。
原始链接：
```
https://raw.githubusercontent.com/Abbott1991/Quantumult-X/main/config/QX-latest.conf
```
## QX 配置引用
### 分流规则（filter_remote）
> 点击规则名称打开文件，长按名称可复制 Raw 链接（电脑端右键复制链接）。

| 名称 | 描述 |
| --- | --- |
| [Claude.list](https://raw.githubusercontent.com/Abbott1991/Quantumult-X/main/rules/Claude.list) | Claude / Anthropic 相关域名分流 |
| [Grok.list](https://raw.githubusercontent.com/Abbott1991/Quantumult-X/main/rules/Grok.list) | Grok / xAI 及 X/Twitter 相关域名分流 |
| [openai.list](https://raw.githubusercontent.com/Abbott1991/Quantumult-X/main/rules/openai.list) | OpenAI / ChatGPT 相关域名分流 |

QX 引用时在复制到的链接后追加参数，例如 `, tag=Claude, force-policy=美国, update-interval=2592000, opt-parser=true, enabled=true`。

### 重写规则（rewrite_remote）
> 点击规则名称打开文件，长按名称可复制 Raw 链接（电脑端右键复制链接）。

| 名称 | 描述 |
| --- | --- |
| [Google.snippet](https://raw.githubusercontent.com/Abbott1991/Quantumult-X/main/rewrite/Google.snippet) | Google 搜索重定向到 .com 域名（如遇频繁跳转请禁用） |
| [Cubox_crack.snippet](https://raw.githubusercontent.com/Abbott1991/Quantumult-X/main/rewrite/Cubox_crack.snippet) | Cubox 点击恢复购买解锁 VIP |

QX 引用时在复制到的链接后追加参数，例如 `, tag=Google跳转, update-interval=-1, opt-parser=true, enabled=true`。

### 阿里云盘签到
```
[rewrite_local]
^https:\/\/(auth|aliyundrive)\.alipan\.com\/v2\/account\/token url script-request-body https://raw.githubusercontent.com/Abbott1991/Quantumult-X/main/scripts/aliyun/aliyun_sign_qx.js
[task_local]
0 9 * * * https://raw.githubusercontent.com/Abbott1991/Quantumult-X/main/scripts/aliyun/aliyun_sign_qx.js, tag=阿里云签到, enabled=true
[mitm]
hostname = auth.alipan.com, auth.aliyundrive.com
```
### 京东签到（QX 抓 Cookie + 青龙运行）

```
[rewrite_local]
^https?:\/\/(api\.m|me-api)\.jd\.com\/ url script-request-header https://raw.githubusercontent.com/Abbott1991/Quantumult-X/main/scripts/jd/jd_cookie_capture.js
[task_local]
# 京东签到由青龙任务 id=3 运行，QX 本地版作为备用默认停用
0,30 * * * * https://raw.githubusercontent.com/Abbott1991/Quantumult-X/main/scripts/jd/jd_cookie_upload.js?v=20261229, tag=京东Cookie补传, enabled=true
event-network https://raw.githubusercontent.com/Abbott1991/Quantumult-X/main/scripts/jd/jd_cookie_upload.js?v=20261229, tag=京东Cookie补传-网络变化, enabled=true
3 9 * * * https://raw.githubusercontent.com/Abbott1991/Quantumult-X/main/scripts/jd/jd_daily_qx.js, tag=京东每日签到（QX本地备用）, enabled=false
38 2,15 * * * https://raw.githubusercontent.com/xiaotaiye88/qx-jd-scripts/master/scripts/jd_dwapp.qx.js?v=v202611260704, tag=积分换话费, enabled=true
[mitm]
hostname = api.m.jd.com, me-api.jd.com
```

用法：打开京东 App 自动抓 Cookie 并写入 QX 本地；`jd_cookie_upload.js` 由 QX 直接引用 GitHub Raw，脚本内置青龙地址 `http://192.168.100.1:5700`。Token 不写入公开仓库：首次把个人本地 `jd_set_token.js` 放进 QX 本地脚本目录并临时添加任务运行一次，把 Token 写入 QX 本地偏好 `jd_ql_token`（该文件含个人 Token，不要上传公开仓库，运行成功后删除临时任务行即可）。之后每 30 分钟或连上家里 Wi-Fi 时，自动把 Cookie 上传到青龙 `JD_COOKIE`（id=8）并触发青龙任务 id=3；不在家连不上青龙会静默，回家联网或下次任务自动重试。若不想用青龙，把 `jd_daily_qx.js` 任务改回 `enabled=true` 即可切回 QX 本地签到。
> 「积分换话费」是第三方仓库 [xiaotaiye88/qx-jd-scripts](https://github.com/xiaotaiye88/qx-jd-scripts) 的 `jd_dwapp.qx.js`（上游 6dylan6/jdpro，入口：首页-赚话费），读的是 `jd_cookie_capture.js` 同步写入的 QX 本地键 `CookiesJD`（格式 `[{"cookie":"pt_key=...;pt_pin=...;"}]`），所以**不需要装 BoxJs**，也不用它的 Cookie 抓包重写。
### 夸克（QX 本地）
```
[rewrite_local]
^https?:\/\/drive-member\.quark\.cn\/1\/clouddrive\/capacity\/growth\/ url script-request-header https://raw.githubusercontent.com/Abbott1991/Quantumult-X/main/scripts/quark/quark_v5.js
^https?:\/\/drive-member\.quark\.cn\/__quark_saved__ url script-echo-response https://raw.githubusercontent.com/Abbott1991/Quantumult-X/main/scripts/quark/quark_show.js
[task_local]
0,30 * * * * https://raw.githubusercontent.com/Abbott1991/Quantumult-X/main/scripts/quark/quark_v5.js, tag=夸克Cookie补传, enabled=true
event-network https://raw.githubusercontent.com/Abbott1991/Quantumult-X/main/scripts/quark/quark_v5.js, tag=夸克Cookie补传-网络变化, enabled=true
5 9 * * * https://raw.githubusercontent.com/Abbott1991/Quantumult-X/main/scripts/quark/quark_sign_qx.js, tag=夸克签到, enabled=true
[mitm]
hostname = drive-member.quark.cn
```
公开版的 `quark_v5.js` 未填 `QL_BASE` / `QL_TOKEN`，只保存本地参数；如需上传青龙，请填在自己的本地副本，不要提交回仓库。

## 工具（tools/）
### ClashVerge
Clash Verge 全局扩展脚本（原 [Abbott1991/ClashVergeGlobalScript](https://github.com/Abbott1991/ClashVergeGlobalScript) 仓库已合并到 `tools/ClashVerge/`）：

- `tools/ClashVerge/GlobalScript.js`：全局扩展脚本
- `tools/ClashVerge/GlobalScript 带教程注释版.js`：带教程注释的版本
- `tools/ClashVerge/README.md`：Clash Verge 安装与配置教程（配图在 `tools/ClashVerge/images/`）

## 资料（docs/）
### 左耳朵
原 [Abbott1991/haoel.github.io](https://github.com/Abbott1991/haoel.github.io) 项目已迁移到 `docs/左耳朵/`（保留原项目全部文件：README、_config.yml、images/、scripts/、.github/）。

## 注意
- 仓库只放代码与规则，不放任何 Cookie / Token / 账号信息。
- `jd_cookie_upload.js` 公开版已内置青龙地址，Token 从 QX 本地偏好 `jd_ql_token` 读取；含 Token 的 `jd_set_token.js` 或本地副本不要提交回仓库。
- `nodes/`、`config/lanren` 下是 2023 年的节点订阅与配置文件，当前 QX 配置未引用；其中 `nodes/VPN`、`nodes/sub` 含节点订阅信息，公开仓库建议删除或移入私有仓库。
- 原 `Abbott1991/qx-scripts` 仓库已停止维护，待 QX 配置全部换到本仓库后可归档/删除。
