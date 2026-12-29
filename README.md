# Quantumult-X

Quantumult X 自用仓库（原 `qx-scripts` 已并入本仓库），按用途分目录存放；QX 配置里直接引用 raw 链接即可，不用每次往手机传文件。

## 目录结构

```
Quantumult-X/
├── rules/                       # 分流规则（filter_remote）
│   ├── Claude.list
│   ├── Grok.list
│   └── openai.list
├── rewrite/                     # 重写规则（rewrite_remote）
│   ├── Google.snippet
│   └── Cubox_crack.snippet
├── scripts/                     # QX 脚本（抓包 / 定时任务）
│   ├── aliyun/
│   │   └── aliyun_sign_qx.js    # 阿里云盘每日签到
│   ├── jd/
│   │   ├── jd_cookie_capture.js # 京东 Cookie 自动抓取
│   │   └── jd_daily_qx.js       # 京东每日签到
│   └── quark/
│       ├── quark_v5.js          # 夸克签到参数抓取（公开版不含青龙 Token）
│       ├── quark_show.js        # 夸克参数查看页
│       └── quark_sign_qx.js     # 夸克每日签到
├── nodes/                       # 节点订阅（当前 QX 配置未引用）
│   ├── VPN
│   └── sub
└── config/                      # 配置文件（当前 QX 配置未引用）
    └── lanren
```

## QX 配置引用

### 分流规则（filter_remote）

```
https://raw.githubusercontent.com/Abbott1991/Quantumult-X/main/rules/Claude.list, tag=Claude, force-policy=美国, update-interval=2592000, opt-parser=true, enabled=true
https://raw.githubusercontent.com/Abbott1991/Quantumult-X/main/rules/Grok.list, tag=Grok, force-policy=美国, update-interval=-1, opt-parser=true, enabled=true
https://raw.githubusercontent.com/Abbott1991/Quantumult-X/main/rules/openai.list, tag=OpenAI, force-policy=美国, update-interval=2592000, opt-parser=true, enabled=true
```

### 重写规则（rewrite_remote）

```
https://raw.githubusercontent.com/Abbott1991/Quantumult-X/main/rewrite/Google.snippet, tag=Google跳转, update-interval=-1, opt-parser=true, enabled=true
https://raw.githubusercontent.com/Abbott1991/Quantumult-X/main/rewrite/Cubox_crack.snippet, tag=Cubox解锁, update-interval=-1, opt-parser=true, enabled=true
```

### 阿里云盘签到

```
[rewrite_local]
^https:\/\/(auth|aliyundrive)\.alipan\.com\/v2\/account\/token url script-request-body https://raw.githubusercontent.com/Abbott1991/Quantumult-X/main/scripts/aliyun/aliyun_sign_qx.js

[task_local]
0 9 * * * https://raw.githubusercontent.com/Abbott1991/Quantumult-X/main/scripts/aliyun/aliyun_sign_qx.js, tag=阿里云签到, enabled=true

[mitm]
hostname = auth.alipan.com, auth.aliyundrive.com
```

### 京东签到（QX 本地）

```
[rewrite_local]
^https?:\/\/(api\.m|me-api)\.jd\.com\/ url script-request-header https://raw.githubusercontent.com/Abbott1991/Quantumult-X/main/scripts/jd/jd_cookie_capture.js

[task_local]
3 9 * * * https://raw.githubusercontent.com/Abbott1991/Quantumult-X/main/scripts/jd/jd_daily_qx.js, tag=京东每日签到, enabled=true
38 2,15 * * * https://raw.githubusercontent.com/xiaotaiye88/qx-jd-scripts/master/scripts/jd_dwapp.qx.js?v=v202611260704, tag=积分换话费, enabled=true

[mitm]
hostname = api.m.jd.com, me-api.jd.com
```

用法：打开京东 App 自动抓 Cookie（收到「京东 Cookie 已抓取」通知）→ 到 QX 任务页手动跑一次「京东每日签到」「积分换话费」看结果。

> 「积分换话费」是第三方仓库 [xiaotaiye88/qx-jd-scripts](https://github.com/xiaotaiye88/qx-jd-scripts) 的 `jd_dwapp.qx.js`（上游 6dylan6/jdpro，入口：首页-赚话费），读的是 `jd_cookie_capture.js` 同步写入的 QX 本地键 `CookiesJD`（格式 `[{"cookie":"pt_key=...;pt_pin=...;"}]`），所以**不需要装 BoxJs**，也不用它的 Cookie 抓包重写。

### 夸克签到（QX 本地）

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

用法：打开夸克 App → 网盘 → 签到页触发抓包，QX 任务页右滑「夸克签到」执行；查看参数可打开 `https://drive-member.quark.cn/__quark_saved__`。

## 注意

- 仓库只放代码与规则，不放任何 Cookie / Token / 账号信息。
- `jd_cookie_capture.js`、`quark_v5.js` 里 `QL_BASE` / `QL_TOKEN` 默认留空（纯 QX 本地模式）；要上传青龙请填在本地副本里，别提交回仓库。
- `nodes/`、`config/` 下是 2023 年的节点订阅与配置文件，当前 QX 配置未引用；其中 `nodes/VPN`、`nodes/sub` 含节点订阅信息，公开仓库建议删除或移入私有仓库。
- 原 `Abbott1991/qx-scripts` 仓库已停止维护，待 QX 配置全部换到本仓库后可归档/删除。