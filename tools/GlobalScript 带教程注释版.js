// ▸ ══════════════════ Clash Verge 扩展脚本：带教程注释版 ══════════════════
// ▸ 说明：本文件保留原脚本的全部代码和原有注释，没有改动一个字符。
// ▸ 教程内容都以「// ▸」开头（整行或行尾），想还原原版，删掉这些注释即可。
// ▸
// ▸ 【核心原理】
// ▸ 扩展脚本只有一个入口：main(config)（在文件最底部）。
// ▸ Clash Verge 把订阅配置作为 config 传进来，你修改后 return config，
// ▸ 返回值就是最终生效的配置。
// ▸ config 的键就是 mihomo 配置文件的顶层字段：
// ▸   proxies / proxy-providers   节点或订阅源（订阅自带）
// ▸   proxy-groups                代理组
// ▸   rules / rule-providers      规则 / 规则集
// ▸   dns、sniffer 等             其他设置
// ▸ 整份脚本的套路：
// ▸   ① 文件上方把各种设置写成常量（const）
// ▸   ② main 里把常量赋给 config 对应的键
// ▸   ③ return config
// ▸
// ▸ 【阅读顺序】
// ▸ 常量区 → rules/ruleProviders → regionConfig → proxyGroups
// ▸ → dnsConfig → snifferConfig → addRegions → main
// ▸ 注意：阅读顺序不等于执行顺序。真正执行时是先调用 main，
// ▸ main 再去使用上面这些常量，最后调用 addRegions。
// ▸ ══════════════════════════════════════════════════════════════════════════
// ▸
// ▸ 【1.1 自定义规则 customRules】
// ▸ const：声明常量，名字叫 customRules，声明后不能再重新赋值。
// ▸ [ ]：数组，里面放多条字符串，用逗号隔开。
// ▸ //：注释，JS 会忽略。把下面例子前面的 // 去掉，这条规则才生效。
// ▸ 规则字符串格式：类型,内容,走哪个代理组
// ▸ 例：DOMAIN-SUFFIX,gstatic.com,节点选择
// ▸     意思是：域名以 gstatic.com 结尾的，走「节点选择」组。
// ▸ 常用规则类型：
// ▸   DOMAIN          完整域名      DOMAIN,www.google.com,组名
// ▸   DOMAIN-SUFFIX   域名后缀      DOMAIN-SUFFIX,google.com,组名
// ▸   DOMAIN-KEYWORD  域名关键词    DOMAIN-KEYWORD,google,组名
// ▸   IP-CIDR         IP 段         IP-CIDR,1.2.3.0/24,组名,no-resolve
// ▸   PROCESS-NAME    进程名        PROCESS-NAME,chrome.exe,组名
// ▸   RULE-SET        规则集        RULE-SET,名字,组名
// ▸ 这个数组稍后会被 ...customRules 展开到 rules 的最前面，所以优先级最高。
const customRules = [
    // 在此添加自定义代理规则。
    // 例如：
    //"DOMAIN-SUFFIX,gstatic.com,节点选择",
];

// 默认测试网址
// ▸ 【1.2 测速参数】
// ▸ generate_204 这个地址访问后返回空内容（HTTP 204），
// ▸ 速度快、流量小，专门用来测延迟。
const test_url = "http://www.google.com/generate_204";
// 测试网址检测间隔
const test_interval = 240;  // ▸ 每 240 秒自动测一次速（单位：秒）
// 测试网址的间隔差值，超过这个差值就会切换节点，越小切换越频繁
const test_tolerance = 80;  // ▸ 容差，单位毫秒：新节点要比当前节点快 80ms 以上才会切换

// 国内DNS服务器,只写最快的一个，写多了会导致访问速度变慢和内核内存占用变大
// ▸ 【1.3 DNS 服务器】
// ▸ tls:// 表示用加密的 DoT（DNS over TLS）协议查询；223.5.5.5 是阿里公共 DNS。
// ▸ 这两个数组稍后会被 [...domesticNameservers] 复制进 dnsConfig，
// ▸ 所以以后想换 DNS，只改这里一处。
const domesticNameservers = [
    "tls://223.5.5.5", // 阿里云公共DNS
];
// 国外DNS服务器，同上
const foreignNameservers = [
    "tls://dns.opendns.com", // OpenDNS
];

// 规则集通用配置
// ▸ 【1.4 规则集通用配置】
// ▸ { }：对象，由「键: 值」组成。
// ▸ 后面每个规则集都会用 ...ruleProviderCommon（展开运算符）把这三项带进去，
// ▸ 避免重复写。
const ruleProviderCommon = {
    type: "http",  // ▸ 规则集从网络下载（另一种是 file，读本地文件）
    format: "mrs",  // ▸ mihomo 的二进制规则格式，体积小、加载快
    interval: 86400,  // ▸ 每 86400 秒（24 小时）更新一次
};

// 代理组通用配置
// ▸ 【1.5 代理组通用配置】
// ▸ 键名里带「-」时必须加引号（如 "disable-udp"），
// ▸ 否则 JS 会把它当成减法而报错，所以这里的键统一加了引号。
// ▸ 用法：{ ...groupBaseOption, name: "Bing", type: "select" }
// ▸ 意思是「把通用配置全带上，再加上 name 和 type」。
// ▸ 注意：展开写在前面，后面写的同名键会覆盖它。
// ▸ 例如「延迟选优」组里写了 interval: test_interval，就覆盖了这里的 300。
const groupBaseOption = {
    "interval": 300,  // ▸ 组内每 300 秒健康检查一次
    "timeout": 3000,  // ▸ 超过 3000 毫秒没响应就算失败
    "url": test_url,  // ▸ 引用上面定义的测速网址
    "lazy": true,  // ▸ 懒加载：组被用到时才测速，省资源
    "hidden": false,  // ▸ 在界面里显示这个组
    "disable-udp": false,  // ▸ 不禁用 UDP
};

// 代理规则
// ▸ 【2.1 rules 规则数组】
// ▸ 规则从上到下匹配，第一条命中的生效，后面不再看。
// ▸ 所以直连、私有地址放前面，gfw、tld-not-cn 这类范围大的放后面，
// ▸ MATCH 兜底放最后。
const rules = [
    // 自定义规则
    // ▸ 展开运算符：把 customRules 里的每一项原样放到这里。放在最前，所以优先级最高。
    ...customRules,
    // 规则集
    // ▸ RULE-SET 规则拆成四段，用逗号分隔：
    // ▸   RULE-SET    规则类型，表示「引用一个规则集」
    // ▸   ipdirect    规则集的名字，必须和 ruleProviders 里的键一致
    // ▸   全局直连     命中后交给哪个代理组，必须和 proxyGroups 里的 name 一致
    // ▸   no-resolve  只用于 IP 类规则：不要为了匹配这条规则而去解析域名。
    // ▸               没有它，每个域名请求都会先被解析成 IP 再比对，会变慢。
    "RULE-SET,ipdirect,全局直连,no-resolve",
    "RULE-SET,ipprivate,全局直连,no-resolve",
    "RULE-SET,telegramcidr,电报消息,no-resolve",
    // ▸ 域名类规则集不需要 no-resolve，所以只有三段。
    "RULE-SET,direct,全局直连",
    "RULE-SET,private,全局直连",
    "RULE-SET,google,谷歌服务",
    "RULE-SET,apple,苹果服务",
    "RULE-SET,bing,Bing",
    "RULE-SET,github,Github",
    "RULE-SET,onedrive,Onedrive",
    "RULE-SET,microsoft,微软服务",
    "RULE-SET,ai,AI",
    "RULE-SET,youtube,YouTube",
    "RULE-SET,netflix_ip,Netflix",
    "RULE-SET,netflix_site,Netflix",
    "RULE-SET,tiktok,TikTok",
    "RULE-SET,adobe,Adobe",
    "RULE-SET,pornhub,Pornhub",
    "RULE-SET,spotify,Spotify",
    "RULE-SET,games,游戏服务",
    "RULE-SET,speedtest,网速测试",
    "RULE-SET,bilibili,Bilibili",
    "RULE-SET,proxy,节点选择",
    "RULE-SET,gfw,节点选择",
    "RULE-SET,tld-not-cn,节点选择",
    // 未匹配的规则
    // ▸ MATCH 只有两段（没有内容），必须放最后，否则它后面的规则永远不会生效。
    "MATCH,漏网之鱼",
];

// 规则集配置
// ▸ 【2.2 ruleProviders 规则集配置】
// ▸ 对象的每个键是规则集的名字，也就是 rules 里 RULE-SET,名字,组名 引用的那个名字。
const ruleProviders = {
    ipdirect: {
        ...ruleProviderCommon,
        // ▸ behavior 决定规则集里装的是什么内容：
        // ▸   ipcidr     IP 段，如 1.2.3.0/24
        // ▸   domain     纯域名列表
        // ▸   classical  混合写法（本脚本没用到）
        // ▸ 规律：geoip/ 目录下的文件用 ipcidr，geosite/ 目录下的用 domain。
        behavior: "ipcidr",
        // ▸ url：规则集的下载地址。这里是 MetaCubeX 维护的 geoip/cn.mrs（中国大陆 IP 段）。
        // ▸ 不同规则集的 url 可以来自不同仓库（比如后面的 ai 来自 DustinWin）。
        url: "https://testingcf.jsdelivr.net/gh/MetaCubeX/meta-rules-dat@meta/geo/geoip/cn.mrs",
        // ▸ path：下载后保存的本地位置。不同规则集的 path 不能重复，否则会互相覆盖。
        path: "./ruleset/cncidr.mrs",
    },
    ipprivate: {
        ...ruleProviderCommon,
        behavior: "ipcidr",
        url: "https://testingcf.jsdelivr.net/gh/MetaCubeX/meta-rules-dat@meta/geo/geoip/private.mrs",
        path: "./ruleset/lancidr.mrs",
    },
    // ▸ 从这里起，direct、google、apple、github 等几十个规则集都是同样的结构：
    // ▸   ...ruleProviderCommon + behavior + url + path
    // ▸ 只改名字、url、path 即可复制扩展。
    direct: {
        ...ruleProviderCommon,
        behavior: "domain",
        url: "https://testingcf.jsdelivr.net/gh/MetaCubeX/meta-rules-dat@meta/geo/geosite/cn.mrs",
        path: "./ruleset/direct.mrs",
    },
    private: {
        ...ruleProviderCommon,
        behavior: "domain",
        url: "https://testingcf.jsdelivr.net/gh/MetaCubeX/meta-rules-dat@meta/geo/geosite/private.mrs",
        path: "./ruleset/private.mrs",
    },
    google: {
        ...ruleProviderCommon,
        behavior: "domain",
        url: "https://github.com/MetaCubeX/meta-rules-dat/raw/refs/heads/meta/geo/geosite/google.mrs",
        path: "./ruleset/google.mrs",
    },
    microsoft: {
        ...ruleProviderCommon,
        behavior: "domain",
        url: "https://github.com/MetaCubeX/meta-rules-dat/raw/refs/heads/meta/geo/geosite/microsoft.mrs",
        path: "./ruleset/microsoft.mrs",
    },
    apple: {
        ...ruleProviderCommon,
        behavior: "domain",
        url: "https://github.com/MetaCubeX/meta-rules-dat/raw/refs/heads/meta/geo/geosite/apple.mrs",
        path: "./ruleset/apple.mrs",
    },
    bing: {
        ...ruleProviderCommon,
        behavior: "domain",
        url: "https://github.com/MetaCubeX/meta-rules-dat/raw/refs/heads/meta/geo/geosite/bing.mrs",
        path: "./ruleset/bing.mrs",
    },
    github: {
        ...ruleProviderCommon,
        behavior: "domain",
        url: "https://github.com/MetaCubeX/meta-rules-dat/raw/refs/heads/meta/geo/geosite/github.mrs",
        path: "./ruleset/github.mrs",
    },
    onedrive: {
        ...ruleProviderCommon,
        behavior: "domain",
        url: "https://github.com/MetaCubeX/meta-rules-dat/raw/refs/heads/meta/geo/geosite/onedrive.mrs",
        path: "./ruleset/onedrive.mrs",
    },
    youtube: {
        ...ruleProviderCommon,
        behavior: "domain",
        url: "https://github.com/MetaCubeX/meta-rules-dat/raw/refs/heads/meta/geo/geosite/youtube.mrs",
        path: "./ruleset/youtube.mrs",
    },
    pornhub: {
        ...ruleProviderCommon,
        behavior: "domain",
        url: "https://github.com/MetaCubeX/meta-rules-dat/raw/refs/heads/meta/geo/geosite/pornhub.mrs",
        path: "./ruleset/pornhub.mrs",
    },
    netflix_ip: {
        ...ruleProviderCommon,
        behavior: "ipcidr",
        url: "https://github.com/MetaCubeX/meta-rules-dat/raw/refs/heads/meta/geo/geoip/netflix.mrs",
        path: "./ruleset/netflix-ip.mrs",
    },
    netflix_site: {
        ...ruleProviderCommon,
        behavior: "domain",
        url: "https://github.com/MetaCubeX/meta-rules-dat/raw/refs/heads/meta/geo/geosite/netflix.mrs",
        path: "./ruleset/netflix-site.mrs",
    },
    adobe: {
        ...ruleProviderCommon,
        behavior: "domain",
        url: "https://github.com/MetaCubeX/meta-rules-dat/raw/refs/heads/meta/geo/geosite/adobe.mrs",
        path: "./ruleset/adobe.mrs",
    },
    ai: {
        ...ruleProviderCommon,
        behavior: "domain",
        url: "https://github.com/DustinWin/ruleset_geodata/releases/download/mihomo-ruleset/ai.mrs",
        path: "./ruleset/ai.mrs",
    },
    bilibili: {
        ...ruleProviderCommon,
        behavior: "domain",
        url: "https://github.com/MetaCubeX/meta-rules-dat/raw/refs/heads/meta/geo/geosite/bilibili.mrs",
        path: "./ruleset/bilibili.mrs",
    },
    tiktok: {
        ...ruleProviderCommon,
        behavior: "domain",
        url: "https://github.com/MetaCubeX/meta-rules-dat/raw/refs/heads/meta/geo/geosite/tiktok.mrs",
        path: "./ruleset/tiktok.mrs",
    },
    spotify: {
        ...ruleProviderCommon,
        behavior: "domain",
        url: "https://github.com/MetaCubeX/meta-rules-dat/raw/refs/heads/meta/geo/geosite/spotify.mrs",
        path: "./ruleset/spotify.mrs",
    },
    speedtest: {
        ...ruleProviderCommon,
        behavior: "domain",
        url: "https://github.com/MetaCubeX/meta-rules-dat/raw/refs/heads/meta/geo/geosite/speedtest.mrs",
        path: "./ruleset/speedtest.mrs",
    },
    games: {
        ...ruleProviderCommon,
        behavior: "domain",
        url: "https://github.com/DustinWin/ruleset_geodata/releases/download/mihomo-ruleset/games-cn.mrs",
        path: "./ruleset/games.mrs",
    },
    telegramcidr: {
        ...ruleProviderCommon,
        behavior: "ipcidr",
        url: "https://github.com/MetaCubeX/meta-rules-dat/raw/refs/heads/meta/geo/geoip/telegram.mrs",
        path: "./ruleset/telegramcidr.mrs",
    },
    proxy: {
        ...ruleProviderCommon,
        behavior: "domain",
        url: "https://github.com/MetaCubeX/meta-rules-dat/raw/refs/heads/meta/geo-lite/geosite/proxy.mrs",
        path: "./rulesets/loyalsoldier/proxy.mrs",
    },
    gfw: {
        ...ruleProviderCommon,
        behavior: "domain",
        url: "https://github.com/MetaCubeX/meta-rules-dat/raw/refs/heads/meta/geo/geosite/gfw.mrs",
        path: "./ruleset/gfw.mrs",
    },
    // ▸ 名字里带「-」时，键要加引号；但在 rules 里引用时写 RULE-SET,tld-not-cn,... 不需要引号。
    "tld-not-cn": {
        ...ruleProviderCommon,
        behavior: "domain",
        url: "https://github.com/MetaCubeX/meta-rules-dat/raw/refs/heads/meta/geo/geosite/tld-!cn.mrs",
        path: "./ruleset/tld-not-cn.mrs",
    },
};


// ▸ 【2.3 三处名字对应关系（最重要）】
// ▸ 加一个新服务，名字要在三处对上：
// ▸   位置            写法
// ▸   ruleProviders   notion: { ... }
// ▸   rules           "RULE-SET,notion,Notion"
// ▸   proxyGroups     { name: "Notion", ... }
// ▸ 规则集名（notion）在前两处一致；组名（Notion）在后两处一致。
// ▸ 拼错任何一个，配置都会加载失败。
// ▸
// ▸ 【小练习：给 Notion 分流】（假设规则库里有 geosite/notion.mrs）
// ▸ 1) 在上面的 ruleProviders 里加：
// ▸      notion: {
// ▸          ...ruleProviderCommon,
// ▸          behavior: "domain",
// ▸          url: "https://github.com/MetaCubeX/meta-rules-dat/raw/refs/heads/meta/geo/geosite/notion.mrs",
// ▸          path: "./ruleset/notion.mrs",
// ▸      },
// ▸ 2) 在 rules 里加（放在 "RULE-SET,proxy,节点选择" 之前）：
// ▸      "RULE-SET,notion,Notion",
// ▸ 3) 在 proxyGroups 里加同名的 Notion 组（见 proxyGroups 末尾的示例）。
// 地区配置
// ▸ 【3. regionConfig 地区配置】
// ▸ 数组里放对象，每个对象描述一个地区：
// ▸   name     生成的代理组的名字（界面里显示的名字）
// ▸   matcher  用 | 分隔的关键词，节点名里含任意一个关键词就归入这个地区
// ▸   icon     图标地址
// ▸ 最后一项「其他」没有 matcher，意思是兜底：前面没归类的节点都放这里，
// ▸ 必须放在数组最后。
// ▸ 写 matcher 的注意事项：
// ▸   ① 大小写敏感，写 "US" 匹配不到 "us"，需要的话把 "us" 也加进去
// ▸   ② 关键词别太短太通用，比如 "IN"、"ID"、"IT" 可能误匹配到不相关的节点名
// ▸   ③ 数组顺序有意义：节点列表模式下，先匹配到的地区先拿走节点（见 addRegions）
// ▸ 想加新地区：复制一段，改 name、matcher、icon。想删：整段删掉。
const regionConfig = [
    {
        name: "🇺🇸 美国 📶",
        matcher: "美国|🇺🇸|US|United States|America",
        icon: "https://fastly.jsdelivr.net/gh/clash-verge-rev/clash-verge-rev.github.io@main/docs/assets/icons/flags/us.svg"
    },
    {
        name: "🇯🇵 日本 📶",
        matcher: "日本|🇯🇵|JP|Japan",
        icon: "https://fastly.jsdelivr.net/gh/clash-verge-rev/clash-verge-rev.github.io@main/docs/assets/icons/flags/jp.svg"
    },
    {
        name: "🇰🇷 韩国 📶",
        matcher: "韩|🇰🇷|kr|korea",
        icon: "https://fastly.jsdelivr.net/gh/clash-verge-rev/clash-verge-rev.github.io@main/docs/assets/icons/flags/kr.svg"
    },
    {
        name: "🇸🇬 新加坡 📶",
        matcher: "新加坡|🇸🇬|SG|狮城|Singapore",
        icon: "https://fastly.jsdelivr.net/gh/clash-verge-rev/clash-verge-rev.github.io@main/docs/assets/icons/flags/sg.svg"
    },
    {
        name: "🇭🇰 香港 📶",
        matcher: "香港|🇭🇰|HK|Hong Kong|HongKong",
        icon: "https://fastly.jsdelivr.net/gh/clash-verge-rev/clash-verge-rev.github.io@main/docs/assets/icons/flags/hk.svg"
    },
    {
        name: "🇹🇼 台湾 📶",
        matcher: "台湾|🇹🇼|tw|taiwan|tai wan",
        icon: "https://fastly.jsdelivr.net/gh/clash-verge-rev/clash-verge-rev.github.io@main/docs/assets/icons/flags/tw.svg"
    },
    {
        name: "🇬🇧 英国 📶",
        matcher: "英|🇬🇧|uk|united kingdom|great britain",
        icon: "https://fastly.jsdelivr.net/gh/clash-verge-rev/clash-verge-rev.github.io@main/docs/assets/icons/flags/gb.svg"
    },
    {
        name: "🇫🇷 法国 📶",
        matcher: "法国|🇫🇷|FR|France",
        icon: "https://fastly.jsdelivr.net/gh/clash-verge-rev/clash-verge-rev.github.io@main/docs/assets/icons/flags/fr.svg"
    },
    {
        name: "🇩🇪 德国 📶",
        matcher: "德国|🇩🇪|DE|germany",
        icon: "https://fastly.jsdelivr.net/gh/clash-verge-rev/clash-verge-rev.github.io@main/docs/assets/icons/flags/de.svg"
    },
    {
        name: "🇵🇱 波兰 📶",
        matcher: "波兰|🇵🇱|Poland|PL|Poland",
        icon: "https://fastly.jsdelivr.net/gh/clash-verge-rev/clash-verge-rev.github.io@main/docs/assets/icons/flags/pl.svg"
    },
    {
        name: "🇳🇱 荷兰 📶",
        matcher: "荷兰|🇳🇱|NL|Netherlands",
        icon: "https://fastly.jsdelivr.net/gh/clash-verge-rev/clash-verge-rev.github.io@main/docs/assets/icons/flags/nl.svg"
    },
    {
        name: "🇮🇪 爱尔兰 📶",
        matcher: "爱尔兰|🇮🇪|IE|Ireland",
        icon: "https://fastly.jsdelivr.net/gh/clash-verge-rev/clash-verge-rev.github.io@main/docs/assets/icons/flags/ie.svg"
    },
    {
        name: "🇸🇪 瑞典 📶",
        matcher: "瑞典|🇸🇪|SE|Sweden",
        icon: "https://fastly.jsdelivr.net/gh/clash-verge-rev/clash-verge-rev.github.io@main/docs/assets/icons/flags/se.svg"
    },
    {
        name: "🇷🇺 俄罗斯 📶",
        matcher: "俄罗斯|🇷🇺|RU|Russia",
        icon: "https://fastly.jsdelivr.net/gh/clash-verge-rev/clash-verge-rev.github.io@main/docs/assets/icons/flags/ru.svg"
    },
    {
        name: "🇮🇹 意大利 📶",
        matcher: "意大利|🇮🇹|IT|Italy",
        icon: "https://fastly.jsdelivr.net/gh/clash-verge-rev/clash-verge-rev.github.io@main/docs/assets/icons/flags/it.svg"
    },
    {
        name: "🇪🇸 西班牙 📶",
        matcher: "西班牙|🇪🇸|ES|Spain",
        icon: "https://fastly.jsdelivr.net/gh/clash-verge-rev/clash-verge-rev.github.io@main/docs/assets/icons/flags/es.svg"
    },
    {
        name: "🇵🇹 葡萄牙 📶",
        matcher: "葡萄牙|🇵🇹|PT|Portugal",
        icon: "https://fastly.jsdelivr.net/gh/clash-verge-rev/clash-verge-rev.github.io@main/docs/assets/icons/flags/pt.svg"
    },
    {
        name: "🇹🇷 土耳其 📶",
        matcher: "土耳其|🇹🇷|TR|Turkey",
        icon: "https://fastly.jsdelivr.net/gh/clash-verge-rev/clash-verge-rev.github.io@main/docs/assets/icons/flags/tr.svg"
    },
    {
        name: "🇦🇷 阿根廷 📶",
        matcher: "阿根廷|🇦🇷|AR|Argentina",
        icon: "https://fastly.jsdelivr.net/gh/clash-verge-rev/clash-verge-rev.github.io@main/docs/assets/icons/flags/ar.svg"
    },
    {
        name: "🇨🇦 加拿大 📶",
        matcher: "加拿大|🇨🇦|CA|Canada",
        icon: "https://fastly.jsdelivr.net/gh/clash-verge-rev/clash-verge-rev.github.io@main/docs/assets/icons/flags/ca.svg"
    },
    {
        name: "🇦🇺 澳大利亚 📶",
        matcher: "澳大利亚|🇦🇺|AU|Australia",
        icon: "https://fastly.jsdelivr.net/gh/clash-verge-rev/clash-verge-rev.github.io@main/docs/assets/icons/flags/au.svg"
    },
    {
        name: "🇮🇷 伊朗 📶",
        matcher: "伊朗|🇮🇷|IR|Iran",
        icon: "https://fastly.jsdelivr.net/gh/clash-verge-rev/clash-verge-rev.github.io@main/docs/assets/icons/flags/ir.svg"
    },
    {
        name: "🇮🇩 印度尼西 📶",
        matcher: "印度尼西亚|印尼|🇮🇩|ID|Indonesia",
        icon: "https://fastly.jsdelivr.net/gh/clash-verge-rev/clash-verge-rev.github.io@main/docs/assets/icons/flags/id.svg"
    },
    {
        name: "🇲🇾 马来西亚 📶",
        matcher: "马来|🇲🇾|MY|Malaysia",
        icon: "https://fastly.jsdelivr.net/gh/clash-verge-rev/clash-verge-rev.github.io@main/docs/assets/icons/flags/my.svg"
    },
    {
        name: "🇵🇭 菲律宾 📶",
        matcher: "菲律宾|🇵🇭|PH|Philippines",
        icon: "https://fastly.jsdelivr.net/gh/clash-verge-rev/clash-verge-rev.github.io@main/docs/assets/icons/flags/ph.svg"
    },
    {
        name: "🇮🇳 印度 📶",
        matcher: "印度|🇮🇳|IN|India",
        icon: "https://fastly.jsdelivr.net/gh/clash-verge-rev/clash-verge-rev.github.io@main/docs/assets/icons/flags/in.svg"
    },
    {
        name: "🇻🇳 越南 📶",
        matcher: "越南|🇻🇳|VN|Vietnam",
        icon: "https://fastly.jsdelivr.net/gh/clash-verge-rev/clash-verge-rev.github.io@main/docs/assets/icons/flags/vn.svg"
    },
    {
        name: "🇹🇭 泰国 📶",
        matcher: "泰国|🇹🇭|TH|Thailand",
        icon: "https://fastly.jsdelivr.net/gh/clash-verge-rev/clash-verge-rev.github.io@main/docs/assets/icons/flags/th.svg"
    },
    {
        name: "🇨🇳 中国 📶",
        matcher: "中国|🇨🇳|CN|cn|china",
        icon: "https://fastly.jsdelivr.net/gh/clash-verge-rev/clash-verge-rev.github.io@main/docs/assets/icons/flags/cn.svg"
    },
    {
        // ▸ 这一项没有 matcher：兜底地区。
        name: "🌐 其他 📶",
        icon: "https://fastly.jsdelivr.net/gh/Koolson/Qure@master/IconSet/Color/Global.png"
    }
];

// 显示节点配置
// ▸ 【4. proxyGroups 代理组】
// ▸ 数组里每个元素是一个组，关键字段：
// ▸   name         组名，rules 里引用的就是它
// ▸   type         select        手动选
// ▸                url-test      自动测速，选延迟最低的
// ▸                fallback      故障转移，按顺序用第一个可用的
// ▸                load-balance  负载均衡
// ▸   proxies      组里有哪些选项：可以是其他组的名字（组可以嵌套）、
// ▸                DIRECT（直连）、REJECT（拦截）
// ▸   include-all  true 表示把订阅里所有节点都放进这个组
// ▸   icon         图标
// ▸ 每个组都以 ...groupBaseOption 开头，把通用配置带进来。
// ▸
// ▸ 整体设计是「rules 指向业务组，业务组指向功能组，功能组指向节点」，例如：
// ▸   rules → 谷歌服务 → 节点选择 → 延迟选优 → 具体节点
// ▸ 只要组名拼写一致，层层引用就不会出错。
const proxyGroups = [
    {
        ...groupBaseOption,
        // ▸ 总入口，大部分规则最终都指向它。proxies 里都是其他组的名字，点进去再选。
        // ▸ 后面 addRegions 会在位置 2 处插入「地区选择」。
        name: "节点选择",
        type: "select",
        proxies: ["延迟选优", "手动选择", "故障转移", "负载均衡(散列)", "负载均衡(轮询)"],
        icon: "https://fastly.jsdelivr.net/gh/Koolson/Qure@master/IconSet/Color/Airport.png",
    },
    {
        ...groupBaseOption,
        // ▸ include-all: true（下面）：把订阅里所有节点放进来，让你手动点。
        name: "手动选择",
        type: "select",
        "include-all": true,
        icon: "https://fastly.jsdelivr.net/gh/clash-verge-rev/clash-verge-rev.github.io@main/docs/assets/icons/adjust.svg",
    },
    {
        ...groupBaseOption,
        // ▸ 被 MATCH 兜底规则引用。proxies 的第一项是默认选中项。
        name: "漏网之鱼",
        type: "select",
        proxies: [
            "全局直连",
            "节点选择",
            "手动选择",
            "延迟选优",
            "故障转移",
        ],
        icon: "https://fastly.jsdelivr.net/gh/clash-verge-rev/clash-verge-rev.github.io@main/docs/assets/icons/fish.svg",
    },
    {
        ...groupBaseOption,
        name: "Bing",
        type: "select",
        proxies: [
            "全局直连",
            "节点选择",
            "手动选择",
            "延迟选优",
            "故障转移",
        ],
        icon: "https://www.bing.com/favicon.ico",
    },
    {
        ...groupBaseOption,
        name: "Github",
        type: "select",
        proxies: [
            "节点选择",
            "手动选择",
            "全局直连",
            "延迟选优",
            "故障转移",
        ],
        icon: "https://www.clashverge.dev/assets/icons/github.svg",
    },
    {
        ...groupBaseOption,
        // ▸ proxies 里的顺序决定默认选中谁：
        // ▸ 谷歌需要代理，所以「节点选择」放最前；
        // ▸ Bing、苹果、微软这类国内也能直连的，「全局直连」放最前。
        // ▸ 可以按自己的需要调整顺序。
        name: "谷歌服务",
        type: "select",
        proxies: [
            "节点选择",
            "手动选择",
            "全局直连",
            "延迟选优",
            "故障转移",
        ],
        icon: "https://www.clashverge.dev/assets/icons/google.svg",
    },
    {
        ...groupBaseOption,
        name: "苹果服务",
        type: "select",
        proxies: [
            "全局直连",
            "节点选择",
            "手动选择",
            "延迟选优",
            "故障转移",
        ],
        icon: "https://www.clashverge.dev/assets/icons/apple.svg",
    },
    {
        ...groupBaseOption,
        name: "微软服务",
        type: "select",
        proxies: [
            "全局直连",
            "节点选择",
            "手动选择",
            "延迟选优",
            "故障转移",
        ],
        icon: "https://fastly.jsdelivr.net/gh/clash-verge-rev/clash-verge-rev.github.io@main/docs/assets/icons/microsoft.svg",
    },
    {
        ...groupBaseOption,
        name: "Onedrive",
        type: "select",
        proxies: [
            "全局直连",
            "节点选择",
            "手动选择",
            "延迟选优",
            "故障转移",
        ],
        icon: "https://fastly.jsdelivr.net/gh/Koolson/Qure@master/IconSet/Color/OneDrive.png",
    },
    {
        ...groupBaseOption,
        name: "AI",
        type: "select",
        proxies: [
            "全局直连",
            "节点选择",
            "手动选择",
            "延迟选优",
            "故障转移",
        ],
        icon: "https://www.clashverge.dev/assets/icons/chatgpt.svg",
    },
    {
        ...groupBaseOption,
        // ▸ 只有「全局直连」一个选项：B 站默认直连（addRegions 之后会再给它追加地区选项）。
        name: "Bilibili",
        type: "select",
        proxies: [
            "全局直连",
        ],
        icon: "https://fastly.jsdelivr.net/gh/Orz-3/mini@master/Color/Bili.png",
    },
    {
        ...groupBaseOption,
        name: "YouTube",
        type: "select",
        proxies: [
            "节点选择",
            "手动选择",
            "延迟选优",
            "故障转移",
        ],
        icon: "https://fastly.jsdelivr.net/gh/clash-verge-rev/clash-verge-rev.github.io@main/docs/assets/icons/youtube.svg",
    },
    {
        ...groupBaseOption,
        name: "Netflix",
        type: "select",
        proxies: [
            "节点选择",
            "手动选择",
            "延迟选优",
            "故障转移",
        ],
        icon: "https://www.clashverge.dev/assets/icons/netflix.svg",
    },
    {
        ...groupBaseOption,
        name: "TikTok",
        type: "select",
        proxies: [
            "节点选择",
            "手动选择",
            "延迟选优",
            "故障转移",
        ],
        icon: "https://fastly.jsdelivr.net/gh/shindgewongxj/WHATSINStash@master/icon/tiktok.png",
    },
    {
        ...groupBaseOption,
        name: "Pornhub",
        type: "select",
        proxies: [
            "节点选择",
            "手动选择",
            "延迟选优",
            "故障转移",
        ],
        icon: "https://fastly.jsdelivr.net/gh/Koolson/Qure@master/IconSet/Color/Pornhub_1.png",
    },
    {
        ...groupBaseOption,
        name: "Spotify",
        type: "select",
        proxies: [
            "全局直连",
            "节点选择",
            "手动选择",
            "延迟选优",
            "故障转移",
        ],
        icon: "https://fastly.jsdelivr.net/gh/Koolson/Qure@master/IconSet/Color/Spotify.png",
    },
    {
        ...groupBaseOption,
        // ▸ 选项里有 REJECT（拦截），可以用来阻断 Adobe 的联网验证。
        name: "Adobe",
        type: "select",
        proxies: [
            "全局直连",
            "REJECT",
            "节点选择",
        ],
        icon: "https://www.adobe.com/favicon.ico",
    },
    {
        ...groupBaseOption,
        name: "游戏服务",
        type: "select",
        proxies: [
            "全局直连",
            "节点选择",
            "手动选择",
            "延迟选优",
            "故障转移",
        ],
        icon: "https://www.clashverge.dev/assets/icons/steam.svg",
    },
    {
        ...groupBaseOption,
        name: "电报消息",
        type: "select",
        proxies: [
            "节点选择",
            "手动选择",
            "延迟选优",
            "故障转移",
        ],
        icon: "https://fastly.jsdelivr.net/gh/clash-verge-rev/clash-verge-rev.github.io@main/docs/assets/icons/telegram.svg",
    },
    {
        ...groupBaseOption,
        // ▸ proxies 里手写了「全局直连」，include-all 再把所有节点加进来。
        // ▸ 注意：因为它带有 include-all，addRegions 不会往里追加地区组。
        name: "网速测试",
        type: "select",
        proxies: ["全局直连",],
        "include-all": true,
        icon: "https://fastly.jsdelivr.net/gh/Koolson/Qure@master/IconSet/Color/Speedtest.png",
    },
    {
        ...groupBaseOption,
        // ▸ round-robin：轮流使用每个节点。
        name: "负载均衡(轮询)",
        type: "load-balance",
        strategy: "round-robin",
        "include-all": true,
        icon: "https://fastly.jsdelivr.net/gh/clash-verge-rev/clash-verge-rev.github.io@main/docs/assets/icons/balance.svg",
    },
    {
        ...groupBaseOption,
        // ▸ consistent-hashing：同一个目标地址总是使用同一个节点，更稳定。
        name: "负载均衡(散列)",
        type: "load-balance",
        strategy: "consistent-hashing",
        "include-all": true,
        icon: "https://fastly.jsdelivr.net/gh/clash-verge-rev/clash-verge-rev.github.io@main/docs/assets/icons/merry_go.svg",
    },
    {
        ...groupBaseOption,
        // ▸ fallback：按顺序使用第一个可用的节点，挂了才换下一个。
        name: "故障转移",
        type: "fallback",
        "include-all": true,
        icon: "https://fastly.jsdelivr.net/gh/clash-verge-rev/clash-verge-rev.github.io@main/docs/assets/icons/ambulance.svg",
    },
    {
        ...groupBaseOption,
        // ▸ DIRECT 直连，REJECT 拦截。很多业务组把它放在选项里，作为「走直连」的出口。
        // ▸ addRegions 会往这里追加「地区选择」。
        name: "全局直连",
        type: "select",
        proxies: [
            "DIRECT",
            "REJECT",
            "节点选择",
            "手动选择",
        ],
        icon: "https://fastly.jsdelivr.net/gh/clash-verge-rev/clash-verge-rev.github.io@main/docs/assets/icons/link.svg",
    },
    {
        ...groupBaseOption,
        // ▸ url-test：定时测速，自动选延迟最低的节点。
        // ▸ 下面的 interval 和 tolerance 覆盖了通用配置里的值
        // ▸ （展开写在前面，后写的同名键生效）。
        name: "延迟选优",
        type: "url-test",
        interval: test_interval,
        tolerance: test_tolerance,
        "include-all": true,
        icon: "https://fastly.jsdelivr.net/gh/clash-verge-rev/clash-verge-rev.github.io@main/docs/assets/icons/speed.svg",
    },
];

// ▸ 【新增一个服务组的示例】（对应 2.3 的 Notion 练习）
// ▸ 照这个格式，追加到上面 proxyGroups 数组里：
// ▸   {
// ▸       ...groupBaseOption,
// ▸       name: "Notion",
// ▸       type: "select",
// ▸       proxies: ["节点选择", "手动选择", "延迟选优", "故障转移"],
// ▸       icon: "https://www.notion.so/favicon.ico",
// ▸   },
// DNS配置
// ▸ 【5. dnsConfig DNS 配置】
// ▸ 每个字段的含义见行尾注释。
const dnsConfig = {
    "enable": true,  // ▸ 启用 DNS 模块
    "ipv6": true,  // ▸ 解析 IPv6 地址（网络不支持 IPv6 的可改 false）
    "prefer-h3": false,  // ▸ 不优先使用 HTTP/3 查询 DoH
    "use-hosts": false,  // ▸ 不使用配置里的 hosts
    "use-system-hosts": true,  // ▸ 使用系统 hosts 文件
    "listen": "0.0.0.0:1053",  // ▸ DNS 监听地址；0.0.0.0 表示局域网其他设备也能访问，不需要可改 127.0.0.1:1053
    "cache-algorithm": "arc",  // ▸ 缓存算法 ARC，命中率较高
    "enhanced-mode": "fake-ip",  // ▸ fake-ip 模式：先返回假 IP，由代理端做真实解析，速度快，也能避免 DNS 污染
    "fake-ip-range": "198.18.0.1/16",  // ▸ 假 IP 的地址段
    "fake-ip-filter-mode": "blacklist",  // ▸ 下面的 fake-ip-filter 是黑名单：名单内的域名不用假 IP，返回真实 IP
    "fake-ip-filter": [
        "+.lan",  // ▸ + 开头：匹配该域名及所有子域名
        "+.local",
        "+.msftconnecttest.com",
        "+.msftncsi.com",
        "localhost.ptlogin2.qq.com",
        "localhost.sec.qq.com",
        "localhost.work.weixin.qq.com",
        "*.localdomain",  // ▸ * 开头：匹配一级子域名
        "*.example",
        "*.invalid",
        "*.localhost",
        "*.test",
        "*.local",
        "*.home.arpa"
    ],
    "nameserver": [...domesticNameservers],  // ▸ 展开常量区的国内 DNS
    "proxy-server-nameserver": [...foreignNameservers, ...domesticNameservers],  // ▸ 用来解析「代理节点自己的域名」，国内外都带上以保证能解析出节点地址
    "nameserver-policy": {},  // ▸ 按域名指定 DNS 的策略，空对象表示不使用
};

// 域名嗅探
// ▸ 【6. snifferConfig 域名嗅探】
// ▸ 当连接只有 IP、没有域名时，从流量里读出域名，让域名规则也能匹配上。
const snifferConfig = {
    "enable": true,  // ▸ 启用嗅探
    "force-dns-mapping": true,  // ▸ 对 redir-host 类型的流量也强制嗅探
    "parse-pure-ip": true,  // ▸ 对纯 IP 连接也做嗅探
    "override-destination": true,  // ▸ 用嗅探到的域名覆盖原目标地址
    "sniff": {
        "TLS": {  // ▸ 嗅探 HTTPS 的端口
            "ports": [443, 8443],
        },
        "HTTP": {
            "ports": [80, "8080-8880"],  // ▸ 端口范围用字符串，写法是 "起-止"
            "override-destination": true,
        },
        "QUIC": {  // ▸ 嗅探 HTTP/3
            "ports": [443, 8443]
        },
    }
};

// 添加地区分组
// ▸ 【7. addRegions 添加地区分组（脚本最复杂的函数）】
// ▸ 作用：根据 regionConfig，给每个地区生成一个自动测速的代理组，
// ▸ 再把这些地区组塞进「节点选择」等组里。
// ▸ 参数 config 是 main 传进来的配置对象，函数直接修改它，所以不需要返回值。
// ▸
// ▸ 订阅有两种写法，处理方式不同：
// ▸   模式 B：订阅源（有 proxy-providers，没有 proxies）
// ▸           → 用 use + filter，让 mihomo 自己按名字筛选节点
// ▸   模式 A：节点列表（有 proxies）
// ▸           → 脚本自己按名字把节点分堆，把节点名写进各组的 proxies
// ▸ 注意：它是往已存在的 config["proxy-groups"] 里 push，
// ▸ 所以 main 必须先给 proxy-groups 赋值，再调用它。
function addRegions(config) {
    // ▸ regions 用来记录最终生成了哪些地区组的名字，最后接入其他组时要用。
    let regions = [];
    // ▸ ! 表示「非」：没有 proxies 时，走订阅源模式（模式 B）。
    if (!config.proxies) {
        if (!config["proxy-providers"]) return;
        // ▸ Object.keys 取出所有订阅源的名字，如 ["订阅1", "订阅2"]。
        const providers = Object.keys(config["proxy-providers"]);
        if (providers.length === 0) return;
        // ▸ exclude 用来累积所有已出现过的关键词，供最后的「其他」组排除用。
        let exclude = "";
        // ▸ 依次处理每个地区。
        for (const region of regionConfig) {
            if (!region.name) continue;
            // ▸ 有 matcher 的普通地区：先把关键词累积进 exclude（第一个直接写，之后用 | 连接）。
            if (region.matcher) {
                exclude += (exclude === "" ? region.matcher : `|${region.matcher}`)
                config["proxy-groups"].push({
                    ...groupBaseOption,
                    name: region.name,
                    type: "url-test",
                    interval: test_interval,
                    tolerance: test_tolerance,
                    // ▸ use：从这些订阅源里取节点；
                    // ▸ filter：只要名字匹配这个正则的节点。matcher 本身就是 a|b|c 的形式，可以直接当正则用。
                    use: providers,
                    filter: region.matcher,
                    icon: region.icon,
                });
            } else {
                // ▸ 没有 matcher 的是「其他」：用 exclude-filter 排除前面所有出现过的关键词，剩下的节点都归到这里。
                config["proxy-groups"].push({
                    ...groupBaseOption,
                    name: region.name,
                    type: "url-test",
                    use: providers,
                    interval: test_interval,
                    tolerance: test_tolerance,
                    "exclude-filter": exclude,
                    icon: region.icon,
                });
            }
            // ▸ 记下这个地区组的名字。
            regions.push(region.name)
        }
    } else {
        // ▸ —— 以下是模式 A：节点列表 ——
        // ▸ config.proxies.map(p => p.name)：把每个节点变成它的名字。
        // ▸ p => p.name 是箭头函数，意思是「输入 p，返回 p.name」。
        // ▸ .filter(Boolean)：去掉空值。
        let names = config.proxies.map(p => p.name).filter(Boolean);
        if (names.length === 0) return;
        for (const region of regionConfig) {
            // ▸ proxies：属于该地区的节点名；noproxies：不属于的。
            let proxies = [], noproxies = [];
            // ▸ 没有 matcher 的「其他」：把剩下的全部拿走。
            if (!region.matcher) {
                proxies = [...names];
                noproxies = [];
            } else {
                // ▸ split("|") 把 "美国|US" 切成 ["美国", "US"]。
                const matches = region.matcher.split("|");
                if (matches.length === 0) continue;
                // ▸ reduce 遍历所有节点名，分成两堆：命中关键词的放进 proxies，没命中的放进 noproxies。
                const result = names.reduce((acc, name) => {
                    // ▸ some：名字只要包含任意一个关键词（name.includes(m)）就算命中。
                    // ▸ 条件 ? 甲 : 乙 是三元表达式，决定这个节点放进哪一堆。
                    (matches.some(m => name.includes(m)) ? acc.proxies : acc.noproxies).push(name);
                    return acc;
                }, { proxies: [], noproxies: [] });
                proxies = result.proxies;
                noproxies = result.noproxies;
            }
            // ▸ 这个地区一个节点都没有，就不生成组；continue 跳到下一个地区。
            if (proxies.length === 0) continue;
            config["proxy-groups"].push({
                ...groupBaseOption,
                name: region.name,
                type: "url-test",
                interval: test_interval,
                tolerance: test_tolerance,
                proxies: proxies,
                icon: region.icon,
            });
            regions.push(region.name);
            // ▸ 所有节点都分完了就提前结束（break）；否则下一轮只在剩下的节点里找。
            // ▸ 所以模式 A 里，一个节点只会归入一个地区（先匹配到的拿走）。
            if (noproxies.length === 0) break;
            names = noproxies;
        }
    }
    // ▸ 没生成任何地区组，就不用往下处理了。
    if (regions.length === 0) return;
    // ▸ —— 把地区组接入其他组 ——  遍历所有代理组，按组名/类型分别处理。
    const entries = config["proxy-groups"];
    for (const entry of entries) {
        // ▸ 没有 proxies 字段的组（比如纯 include-all 的组）直接跳过。
        if (!entry || !entry.proxies) continue;
        if (entry.name === "节点选择") {
            if (entry.proxies.length > 1) {
                // ▸ splice(2, 0, x)：在下标 2 的位置插入 x，不删除任何东西。
                // ▸ 效果：「地区选择」排在「节点选择」的第三个选项。
                entry.proxies.splice(2, 0, "地区选择");
            }
        } else if (entry.name === "全局直连") {
            // ▸ push：追加到数组末尾。「全局直连」组末尾追加「地区选择」。
            entry.proxies.push("地区选择");
        } else if (entry.type === "select" && !entry.hasOwnProperty("include-all")) {
            // ▸ 其他手写了 proxies 的 select 组（YouTube、AI 等，不含 include-all 的）：
            // ▸ 把每个地区组都追加进去，这样可以直接在这些组里选「美国」「日本」。
            entry.proxies.push(...regions)
        }
    }
    // ▸ 在位置 1 插入一个「地区选择」组，里面放所有地区组。
    if (entries.length > 0) {
        entries.splice(1, 0, {
            ...groupBaseOption,
            name: "地区选择",
            type: "select",
            proxies: regions,
            icon: "https://fastly.jsdelivr.net/gh/Koolson/Qure@master/IconSet/Color/World_Map.png",
        })
    }
    // ▸ entries 和 config["proxy-groups"] 本来就是同一个数组，这行是保险写法。
    config["proxy-groups"] = entries;
}

// 主函数
// ▸ 【8. main 主函数】
// ▸ Clash Verge 会自动调用 main，不需要你手动调用。
// ▸ 流程：校验 → 全局设置 → 把常量赋给 config → 地区分组 → return。
function main(config) {
    // ▸ —— 8.1 校验 ——
    // ▸ ?. 是可选链：config 或 proxies 不存在时返回 undefined，不会报错。
    // ▸ ?? 是空值合并：左边是 undefined/null 时，用右边的 0。
    const proxyCount = config?.proxies?.length ?? 0;
    const proxyProviderCount =
        typeof config?.["proxy-providers"] === "object"
            ? Object.keys(config["proxy-providers"]).length
            : 0;
    // ▸ 没有任何节点或订阅源，主动 throw 报错，Verge 里会显示这条提示。
    if (proxyCount === 0 && proxyProviderCount === 0) {
        throw new Error("配置文件中未找到任何代理");
    }

    // 配置
    // ▸ —— 8.2 全局设置 ——
    config["profile"] = {
        "store-selected": true,  // ▸ 记住你在各个组里的手动选择
        "store-fake-ip": true,  // ▸ 持久化 fake-ip 映射，重启后不丢
    };
    // Geo设置
    config["geodata-loader"] = "standard";  // ▸ geo 数据加载方式：标准（兼容性好，内存稍多）
    config["geosite-matcher"] = "mph";  // ▸ geosite 匹配算法：mph，更快
    // 全局客户端指纹
    config["global-client-fingerprint"] = "chrome";  // ▸ 全局 TLS 指纹伪装成 Chrome
    config["global-ua"] = "chrome";  // ▸ 全局 UA（下载规则集、订阅时使用）
    // 统一延迟
    config["unified-delay"] = true;  // ▸ 统一延迟：去掉握手耗时，各节点延迟更可比
    // TCP 并发
    config["tcp-concurrent"] = true;  // ▸ TCP 并发：同时连多个 IP，取最快的
    // 域名服务
    config["foreign_nameservers"] = foreignNameservers;  // ▸ 脚本作者自定义的键（不是 mihomo 标准字段），方便别处引用；删掉不影响使用
    config["domestic_nameservers"] = domesticNameservers;
    // DNS配置
    // ▸ —— 8.3 把前面写好的常量赋给 config ——
    // ▸ 这是整体覆盖：订阅自带的同名内容会被替换。
    // ▸ 想保留订阅自带的规则，把 config["rules"] = rules; 改成：
    // ▸   config["rules"] = [...customRules, ...(config["rules"] ?? [])];
    config["dns"] = dnsConfig;
    // 域名嗅探
    config["sniffer"] = snifferConfig;
    // 规则
    config["rule-providers"] = ruleProviders;
    config["rules"] = rules;
    // 代理组
    config["proxy-groups"] = proxyGroups;
    // 地区分组
    // ▸ —— 8.4 地区分组 ——  必须放在 proxy-groups 赋值之后。不想要地区分组就注释掉这一行。
    addRegions(config);
    // 返回修改后的配置
    // ▸ —— 8.5 返回 ——  忘记 return 会导致配置丢失，一定要写。
    return config;
}

// ▸ ══════════════════════ 附录：定制配方 / 常见错误 / 调试 / 语法 ══════════════════════
// ▸
// ▸ 【定制配方】
// ▸ 配方 1：给某个网站单独分流
// ▸   在 customRules 里加：  "DOMAIN-SUFFIX,notion.so,节点选择",
// ▸ 配方 2：新增一个分流服务
// ▸   规则集 + 规则 + 代理组，三处名字对上（见 2.3 与 proxyGroups 末尾的示例）。
// ▸ 配方 3：删除某个服务
// ▸   三处一起删：ruleProviders 里的、rules 里的、proxyGroups 里的。
// ▸   只删一处会因为引用不存在而报错。
// ▸ 配方 4：增删地区
// ▸   改 regionConfig：想删整段删掉；想加就复制一段，改 name、matcher、icon。
// ▸ 配方 5：换 DNS
// ▸   改常量区的 domesticNameservers / foreignNameservers。
// ▸ 配方 6：保留订阅自带的规则和代理组，只追加自己的
// ▸   config["rules"] = [...customRules, ...(config["rules"] ?? [])];
// ▸   config["proxy-groups"] = [...(config["proxy-groups"] ?? []), ...proxyGroups];
// ▸   （注意组名不要重复）
// ▸ 配方 7：不想要地区分组
// ▸   把 main 里的 addRegions(config); 注释掉。
// ▸
// ▸ 【常见错误】
// ▸   1. 规则里引用的组名，在 proxy-groups 里不存在       → 配置加载失败
// ▸   2. 组的 proxies 里写了不存在的组名                  → 配置加载失败
// ▸   3. 规则集名拼写和 ruleProviders 里的键不一致         → 配置加载失败
// ▸   4. 不同规则集的 path 重复                           → 互相覆盖
// ▸   5. MATCH 没放在最后                                 → 后面的规则都不会生效
// ▸   6. IP 类规则忘了 no-resolve                         → 速度变慢
// ▸   7. 键名带「-」却没加引号（如 include-all）           → JS 语法错误
// ▸   8. 括号不配对、逗号多了或少了                        → JS 语法错误
// ▸   9. 忘了 return config                               → 配置丢失
// ▸  10. 同一个组名出现两次                               → 行为不可预期
// ▸
// ▸ 【调试方法】
// ▸   1. 在 Clash Verge 的「订阅」页面，右键你的配置，选「扩展脚本」，粘贴并保存
// ▸   2. 保存后看是否有报错提示
// ▸   3. 想查看变量的值，可以用：
// ▸        console.log(JSON.stringify(config["proxy-groups"], null, 2));
// ▸      然后在 Verge 的日志里查看输出
// ▸   4. 改一点测一点，不要一次改太多，出错时容易定位
// ▸   5. 修改前先备份原脚本
// ▸
// ▸ 【JS 语法速查（本脚本用到的全部语法）】
// ▸   const a = 1;                    声明常量
// ▸   let b = [];                     声明变量（之后可以改）
// ▸   [1, 2, 3]                       数组
// ▸   { name: "x", type: "select" }   对象
// ▸   obj.name   obj["name"]          读取对象的值（键名带 - 时只能用方括号）
// ▸   [...arr1, ...arr2]              展开数组，合并成新数组
// ▸   { ...obj1, key: 1 }             展开对象，后写的同名键覆盖前面的
// ▸   `${x} 文字`                     模板字符串，把变量嵌入文本
// ▸   arr.push(x)                     末尾追加
// ▸   arr.splice(i, 0, x)             在下标 i 处插入 x
// ▸   arr.map(f)                      把每一项变换成新数组
// ▸   arr.filter(f)                   保留满足条件的项
// ▸   arr.some(f)                     是否至少有一项满足条件
// ▸   arr.reduce(f, 初值)             遍历累积成一个结果
// ▸   str.includes("x")               字符串是否包含 "x"
// ▸   str.split("|")                  按 | 切成数组
// ▸   p => p.name                     箭头函数，输入 p，返回 p.name
// ▸   a?.b                            可选链，a 不存在时不报错
// ▸   a ?? b                          a 为 undefined/null 时用 b
// ▸   cond ? x : y                    三元表达式
// ▸   for (const x of arr) { }        遍历数组
// ▸   continue                        跳过本次循环
// ▸   break                           结束整个循环
// ▸   throw new Error("消息")          抛出错误
