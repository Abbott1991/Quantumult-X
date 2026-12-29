/*
 * 夸克网盘每日签到 —— Quantumult X 任务脚本（直接签到版）
 *
 * 和 QX 上的阿里云盘签到一样：不需要青龙、不需要电脑，QX 定时任务直接调用夸克接口签到。
 * 参数来自 quark_v5.js 抓包后存在手机本地的 quark_sign_accounts（最多 2 个账号），
 * 自动兼容 v3 旧键 quark_sign_query / quark_sign_ua。
 *
 * QX 配置：
 *   [task_local]
 *   5 9 * * * https://raw.githubusercontent.com/Abbott1991/Quantumult-X/main/scripts/quark/quark_sign_qx.js, tag=夸克签到, enabled=true
 *   （抓包用 scripts/quark/quark_v5.js，配置见其文件头注释）
 *
 * 在 QX「任务」页向右滑动「夸克签到」可手动立即执行。
 * 说明：查询/签到的接口、参数（去 __t= / sign_cyclic=、补 __t 时间戳）、请求头与青龙版一致：
 *      GET  https://drive-member.quark.cn/1/clouddrive/capacity/growth/info?__t=...&sign_cyclic=true&<query>
 *      POST https://drive-member.quark.cn/1/clouddrive/capacity/growth/sign?<query>   body {"sign_cyclic":true}
 *      成功 code=0（sign_daily_reward 字节）；已签 cap_sign.sign_daily=true 或 code=44210
 */

const HOST = "https://drive-member.quark.cn";
const ORIGIN = "https://b.quark.cn";
const DEFAULT_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 27_3 like Mac OS X; zh-cn) AppleWebKit/601.1.46 (KHTML, like Gecko) Mobile/24C5037i Quark/10.20.5.1093 QKCloud/10.20.5.1093 Mobile";
const K_ACCOUNTS = "quark_sign_accounts";
const K_LEGACY_Q = "quark_sign_query";
const K_LEGACY_U = "quark_sign_ua";

console.log("[quark_sign_qx] loaded");

function paramOf(query, name) {
  var parts = (query || "").split("&");
  for (var i = 0; i < parts.length; i++) {
    var p = parts[i];
    var j = p.indexOf("=");
    if (j > 0 && p.slice(0, j) === name) return p.slice(j + 1);
  }
  return "";
}

function cleanQuery(raw) {
  raw = (raw || "").trim();
  if (raw.indexOf("http") === 0) raw = raw.indexOf("?") >= 0 ? raw.slice(raw.indexOf("?") + 1) : "";
  if (raw.charAt(0) === "?") raw = raw.slice(1);
  return raw.split("&").filter(function (p) {
    return p && p.indexOf("__t=") !== 0 && p.indexOf("sign_cyclic=") !== 0;
  }).join("&");
}

function loadAccounts() {
  var list = [];
  var raw = $prefs.valueForKey(K_ACCOUNTS);
  if (raw) {
    try { list = JSON.parse(raw) || []; } catch (e) { list = []; }
  }
  if (!Array.isArray(list)) list = [];
  if (!list.length) {
    var lq = $prefs.valueForKey(K_LEGACY_Q) || "";
    var lu = $prefs.valueForKey(K_LEGACY_U) || "";
    if (lq) list = [{ q: lq, ua: lu }];
  }
  return list.filter(function (a) {
    if (!a || !a.q) return false;
    var q = cleanQuery(a.q);
    return !!paramOf(q, "kps") && !!paramOf(q, "sign") && !!paramOf(q, "vcode");
  });
}

function parseJson(body) {
  try { return JSON.parse(body); } catch (e) { return null; }
}

function fetchJson(url, method, headers, body) {
  var opt = { url: url, method: method, headers: headers };
  if (body !== undefined) opt.body = body;
  return $task.fetch(opt).then(function (r) {
    if (!r || r.statusCode < 200 || r.statusCode >= 300) {
      throw new Error("HTTP " + (r ? r.statusCode : "?"));
    }
    var j = parseJson(r.body);
    if (!j) throw new Error("返回不是 JSON");
    return j;
  });
}

function signOne(idx, acct) {
  var label = "账号" + idx;
  var query = cleanQuery(acct.q);
  var ua = acct.ua || DEFAULT_UA;
  var headers = {
    "Origin": ORIGIN,
    "Referer": ORIGIN + "/",
    "User-Agent": ua,
    "Accept": "*/*"
  };
  var infoUrl = HOST + "/1/clouddrive/capacity/growth/info?__t=" + Date.now() + "&sign_cyclic=true&" + query;

  return fetchJson(infoUrl, "GET", headers).then(function (info) {
    var data = (info && info.data) || {};
    var cap = data.cap_sign || {};
    var total = (data.cap_growth || {}).cur_total_sign_day;
    if (info.code !== 0 || !cap || Object.keys(cap).length === 0) {
      throw new Error("状态查询失败: " + info.code + " " + (info.message || "") + "（参数可能失效，打开夸克 App → 网盘 → 签到 页重抓一次）");
    }
    if (cap.sign_daily) {
      return { ok: true, text: label + "：今日已签到（连续第 " + cap.sign_progress + " 天，共 " + total + " 天）" };
    }
    var signHeaders = {
      "Origin": ORIGIN,
      "Referer": ORIGIN + "/",
      "User-Agent": ua,
      "Accept": "*/*",
      "Content-Type": "application/json"
    };
    return fetchJson(HOST + "/1/clouddrive/capacity/growth/sign?" + query, "POST", signHeaders, JSON.stringify({ sign_cyclic: true })).then(function (s) {
      if (s.code === 0 && s.data) {
        var reward = Math.round((s.data.sign_daily_reward || 0) / 1048576);
        return { ok: true, text: label + "：签到成功 +" + reward + "MB" };
      }
      if (s.code === 44210) {
        return { ok: true, text: label + "：今日已签到" };
      }
      throw new Error("签到失败: " + s.code + " " + (s.message || ""));
    });
  }).catch(function (err) {
    var msg = (err && err.message) ? err.message : String(err);
    console.log("[quark_sign_qx] " + label + " error: " + msg);
    return { ok: false, text: label + "：❌ " + msg };
  });
}

var accounts = loadAccounts();
if (!accounts.length) {
  console.log("[quark_sign_qx] no accounts");
  $notify("夸克签到", "手机里还没有可用的夸克参数", "打开夸克 App → 网盘 → 签到 页面，让 QX 抓一次（quark_v5.js）");
  $done({});
} else {
  console.log("[quark_sign_qx] accounts=" + accounts.length);
  var results = [];
  var i = 0;
  (function next() {
    if (i >= accounts.length) {
      var okCount = 0;
      for (var k = 0; k < results.length; k++) if (results[k].ok) okCount++;
      var lines = results.map(function (r) { return r.text; }).join("\n");
      console.log("[quark_sign_qx] done: " + lines.replace(/\n/g, " | "));
      $notify("夸克签到结果", (okCount === results.length ? "✅ " : "⚠️ ") + "成功 " + okCount + "/" + results.length + " 个账号", lines);
      $done({});
      return;
    }
    var idx = i + 1;
    var acct = accounts[i];
    i++;
    signOne(idx, acct).then(function (res) {
      results.push(res);
      next();
    });
  })();
}
