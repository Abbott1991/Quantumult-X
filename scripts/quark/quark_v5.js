/*
 * 夸克网盘签到参数抓取 v5 —— Quantumult X 脚本
 *
 * 相比 v4 的修正：
 *  1) 抓包只存本地、立刻 $done({}) 放行请求，不再在抓包时联网上传青龙。
 *     （v4 在抓包时同步上传，会卡住夸克 App 的请求 → App 报「网络错误」；
 *       而且每个 growth 请求都重跑上传+弹窗 → 通知刷屏）
 *  2) 弹窗只在抓到「新账号」时弹一次；同账号刷新参数静默更新。
 *  3) 上传交给任务：每 30 分钟定时 / 连上家里 WiFi 的 event-network / 任务页右滑手动执行。
 *     任务里加了「参数没变就不传」的判断，不会每 30 分钟重复上传、重复触发签到。
 *
 * 多账号：本地保存最近 2 个账号（按 kps 去重）
 *
 * 公开仓库版说明：QL_BASE / QL_TOKEN 默认留空（仅 QX 本地保存参数，不上传青龙）。
 * 需要同步青龙请在本地副本里填写，不要把青龙 token 提交回公开仓库。
 * 日常签到用 scripts/quark/quark_sign_qx.js 直接读手机本地参数执行，不需要青龙。
 *
 * [rewrite_local]
 * ^https?:\/\/drive-member\.quark\.cn\/1\/clouddrive\/capacity\/growth\/ url script-request-header https://raw.githubusercontent.com/Abbott1991/Quantumult-X/main/scripts/quark/quark_v5.js
 * ^https?:\/\/drive-member\.quark\.cn\/__quark_saved__ url script-echo-response https://raw.githubusercontent.com/Abbott1991/Quantumult-X/main/scripts/quark/quark_show.js
 *
 * [task_local]
 * 0,30 * * * * https://raw.githubusercontent.com/Abbott1991/Quantumult-X/main/scripts/quark/quark_v5.js, tag=夸克Cookie补传, enabled=true
 * event-network https://raw.githubusercontent.com/Abbott1991/Quantumult-X/main/scripts/quark/quark_v5.js, tag=夸克Cookie补传-网络变化, enabled=true
 * 5 9 * * * https://raw.githubusercontent.com/Abbott1991/Quantumult-X/main/scripts/quark/quark_sign_qx.js, tag=夸克签到, enabled=true
 *
 * [mitm]
 * hostname = ...,drive-member.quark.cn
 */

const QL_BASE = "";                     // 可选：青龙地址（例如 http://192.168.192.34:5700），留空 = 不上传
const QL_TOKEN = "";                    // 可选：青龙面板 token，留空 = 不上传（切勿提交到公开仓库）
const TASK_ID = 1;                      // 青龙「夸克签到」任务 id
const K_ACCOUNTS = "quark_sign_accounts";
const K_UPLOADED = "quark_sign_uploaded"; // 上一次成功上传的账号快照，用于「没变就不传」
const K_LEGACY_Q = "quark_sign_query"; // v3 旧键，用于迁移已经抓到的第 1 个账号
const K_LEGACY_U = "quark_sign_ua";
const SLOTS = [
  { qid: 4, uid: 5, qname: "QUARK_QUERY",  uname: "QUARK_UA"  },
  { qid: 6, uid: 7, qname: "QUARK_QUERY2", uname: "QUARK_UA2" }
];

console.log("[quark_v5] loaded, hasRequest=" + (typeof $request !== "undefined") + ", prefsType=" + (typeof $prefs));

function paramOf(query, name) {
  var parts = (query || "").split("&");
  for (var i = 0; i < parts.length; i++) {
    var p = parts[i];
    var j = p.indexOf("=");
    if (j > 0 && p.slice(0, j) === name) return p.slice(j + 1);
  }
  return "";
}

function cleanQuery(q) {
  return (q || "").split("&").filter(function (p) {
    return p && p.indexOf("__t=") !== 0 && p.indexOf("sign_cyclic=") !== 0;
  }).join("&");
}

function accountKey(query) {
  var kps = paramOf(query, "kps");
  return kps ? ("kps:" + kps) : ("q:" + query);
}

function loadAccounts() {
  var list = [];
  var raw = $prefs.valueForKey(K_ACCOUNTS);
  if (raw) {
    try { list = JSON.parse(raw) || []; } catch (e) { list = []; }
  }
  if (!Array.isArray(list)) list = [];
  if (!list.length) {
    // 迁移 v3 已抓到的第 1 个账号
    var lq = $prefs.valueForKey(K_LEGACY_Q) || "";
    var lu = $prefs.valueForKey(K_LEGACY_U) || "";
    if (lq && lq.indexOf("kps=") >= 0) list = [{ q: lq, ua: lu, t: Date.now() }];
  }
  return list.filter(function (a) { return a && a.q; });
}

function saveAccounts(list) {
  $prefs.setValueForKey(JSON.stringify(list), K_ACCOUNTS);
}

function saveCapture(query, ua) {
  var list = loadAccounts();
  var key = accountKey(query);
  var entry = { q: query, ua: ua, t: Date.now() };
  var idx = -1;
  for (var i = 0; i < list.length; i++) {
    if (accountKey(list[i].q) === key) { idx = i; break; }
  }
  var isNew = idx < 0;
  if (!isNew) {
    list[idx] = entry;
  } else {
    list.push(entry);
    if (list.length > SLOTS.length) list = list.slice(list.length - SLOTS.length);
  }
  saveAccounts(list);
  return { list: list, isNew: isNew };
}

function accountsSig(list) {
  return list.map(function (a) { return (a.q || "") + "|" + (a.ua || ""); }).join("\n");
}

function qlHeaders() {
  return { "Content-Type": "application/json", "Authorization": "Bearer " + QL_TOKEN };
}

function putEnvBox(slot, query, ua) {
  return $task.fetch({
    url: QL_BASE + "/api/envs", method: "PUT", headers: qlHeaders(),
    body: JSON.stringify({ id: slot.qid, name: slot.qname, value: query })
  }).then(function (r1) {
    if (r1.statusCode !== 200) throw new Error("env " + slot.qname + " HTTP " + r1.statusCode);
    return $task.fetch({
      url: QL_BASE + "/api/envs", method: "PUT", headers: qlHeaders(),
      body: JSON.stringify({ id: slot.uid, name: slot.uname, value: ua })
    });
  }).then(function (r2) {
    if (r2.statusCode !== 200) throw new Error("env " + slot.uname + " HTTP " + r2.statusCode);
  });
}

function uploadAll() {
  var list = loadAccounts();
  var sig = accountsSig(list);
  if (!list.length) { $done({}); return; }
  var i = 0;
  function step() {
    if (i >= list.length) {
      $task.fetch({
        url: QL_BASE + "/api/crons/run", method: "PUT", headers: qlHeaders(),
        body: JSON.stringify([TASK_ID])
      }).then(function () {
        $prefs.setValueForKey(sig, K_UPLOADED);
        $notify("夸克签到参数已补传", "✅ 已写入青龙（共 " + list.length + " 个账号）并触发签到", "");
        $done({});
      }, function (err) {
        // env 已写入成功，只是触发任务失败：也记下快照，避免每 30 分钟重复写
        $prefs.setValueForKey(sig, K_UPLOADED);
        console.log("[quark_v5] trigger cron failed: " + (err && err.message ? err.message : err));
        $notify("夸克签到参数已补传", "已写入青龙（共 " + list.length + " 个账号）", "触发签到失败，可稍后在面板手动运行");
        $done({});
      });
      return;
    }
    var slot = SLOTS[i];
    var acct = list[i];
    putEnvBox(slot, acct.q, acct.ua).then(function () {
      i++;
      step();
    }, function (err) {
      // 连不上青龙（不在家 / token 过期等）：静默，下次任务或回家联网时自动重试
      console.log("[quark_v5] upload failed: " + (err && err.message ? err.message : err));
      $done({});
    });
  }
  step();
}

if (typeof $request !== "undefined") {
  // ===== 抓包模式：只存本地，立刻放行请求，不联网、不弹窗（除新账号） =====
  try {
    const url = $request.url || "";
    const q = {};
    (function () {
      var i = url.indexOf("?");
      if (i < 0) return;
      url.slice(i + 1).split("#")[0].split("&").forEach(function (p) {
        var j = p.indexOf("=");
        if (j > 0) q[p.slice(0, j)] = p.slice(j + 1);
      });
    })();
    const path = url.indexOf("?") >= 0 ? url.split("?")[0] : url;
    const query = cleanQuery(url.indexOf("?") >= 0 ? url.slice(url.indexOf("?") + 1).split("#")[0] : "");
    const hasKey = !!paramOf(query, "kps") && !!paramOf(query, "sign") && !!paramOf(query, "vcode");
    const prOk = !q.pr || q.pr === "qk_clouddrive" || q.pr === "ucpro";
    var ua = "";
    const hdr = $request.headers || {};
    for (const k in hdr) {
      if (k.toLowerCase() === "user-agent") { ua = hdr[k]; break; }
    }
    console.log("[quark_v5] capture path=" + path.slice(-48) + " hasKey=" + hasKey + " pr=" + (q.pr || "") + " prOk=" + prOk);
    if (hasKey && prOk) {
      var r = saveCapture(query, ua);
      console.log("[quark_v5] saved accounts=" + r.list.length + " isNew=" + r.isNew + " key=" + accountKey(query).slice(0, 16));
      if (r.isNew) {
        $notify("夸克签到参数已保存", "已抓到账号" + r.list.length + "（共 " + r.list.length + " 个账号）",
          "QX 任务页右滑「夸克签到」可立即执行；如需同步青龙请在本地副本填 QL_BASE / QL_TOKEN");
      }
    }
  } catch (e) {
    console.log("[quark_v5] capture error: " + e);
  }
  $done({});
} else {
  // ===== 定时 / 手动 / 网络变化模式（只有填了 QL_BASE + QL_TOKEN 才上传青龙） =====
  var list = loadAccounts();
  var sig = accountsSig(list);
  var uploaded = $prefs.valueForKey(K_UPLOADED) || "";
  var canUpload = !!(QL_BASE && QL_TOKEN);
  var need = list.length > 0 && sig !== uploaded && canUpload;
  console.log("[quark_v5] task accounts=" + list.length + " needUpload=" + need + " canUpload=" + canUpload);
  if (need) {
    uploadAll();
  } else {
    $done();
  }
}
