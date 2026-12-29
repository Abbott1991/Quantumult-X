/*
 * 京东 Cookie 自动抓取 —— Quantumult X 脚本（分类：京东 jd/）
 *
 * 这个脚本做什么：
 *   打开京东 App（或 m.jd.com）时，自动从请求头里抓取登录凭证 pt_key + pt_pin（也就是 JD_COOKIE），
 *   存到 QX 本地（$prefs 键 jd_cookie_accounts），并同步写一份到 QX 本地键 CookiesJD
 *   （格式 [{"cookie":"pt_key=...;pt_pin=...;"}]，给圈X「积分换话费」脚本 jd_dwapp.qx.js 直接读取，不需要装 BoxJs）。
 *   只存本地、立刻放行请求不卡 App；抓到新账号才弹一次通知。
 *   配合 jd/jd_daily_qx.js 即可在 QX 本地完成京东每日签到，不需要青龙面板。
 *
 *   可选：在下面填好 QL_BASE + QL_TOKEN 后，会定时把 Cookie 上传到青龙的 JD_COOKIE 并触发签到任务；
 *   公开仓库版默认留空 = 不上传（避免把青龙 token 提交到公开仓库）。
 *
 * QX 配置：
 *   [rewrite_local]
 *   ^https?:\/\/(api\.m|me-api)\.jd\.com\/ url script-request-header https://raw.githubusercontent.com/Abbott1991/Quantumult-X/main/scripts/jd/jd_cookie_capture.js
 *
 *   [task_local]
 *   3 9 * * * https://raw.githubusercontent.com/Abbott1991/Quantumult-X/main/scripts/jd/jd_daily_qx.js, tag=京东每日签到, enabled=true
 *   38 2,15 * * * https://raw.githubusercontent.com/xiaotaiye88/qx-jd-scripts/master/scripts/jd_dwapp.qx.js?v=v202611260704, tag=积分换话费, enabled=true
 *   （积分换话费是第三方脚本，读本脚本写入的 CookiesJD；不需要它的 Cookie 抓包和 BoxJs）
 *
 *   [task_local]   （仅需要上传青龙时才加）
 *   0,30 * * * * https://raw.githubusercontent.com/Abbott1991/Quantumult-X/main/scripts/jd/jd_cookie_capture.js, tag=京东Cookie补传, enabled=true
 *   event-network https://raw.githubusercontent.com/Abbott1991/Quantumult-X/main/scripts/jd/jd_cookie_capture.js, tag=京东Cookie补传-网络变化, enabled=true
 *
 *   [mitm]
 *   hostname = api.m.jd.com, me-api.jd.com
 *
 * 说明：
 *   - 支持多账号：本地最多保存 5 个账号，按 pt_pin 去重，用换行拼给 JD_COOKIE
 *   - 内容没变不会重复上传
 *   - CookiesJD 与本地账号列表保持一致（数组里每项只有 cookie 字段）
 */

const QL_BASE = "";                     // 可选：青龙地址（例如 http://192.168.192.34:5700），留空 = 不上传
const QL_TOKEN = "";                    // 可选：青龙面板 token，留空 = 不上传（切勿提交到公开仓库）
const ENV_ID = 8;                       // 青龙环境变量 JD_COOKIE 的 id
const ENV_NAME = "JD_COOKIE";
const TASK_ID = 3;                      // 青龙「京东每日签到」任务 id
const K_ACCOUNTS = "jd_cookie_accounts";
const K_COOKIES_JD = "CookiesJD";         // 圈X 生态通用键：给 jd_dwapp.qx.js（积分换话费）等第三方脚本读
const K_UPLOADED = "jd_cookie_uploaded"; // 上一次成功上传的快照，用于「没变就不传」
const MAX_ACCOUNTS = 5;

console.log("[jd_cookie] loaded, hasRequest=" + (typeof $request !== "undefined") + ", prefsType=" + (typeof $prefs));

function pinOf(ck) {
  var m = (ck || "").match(/pt_pin=([^;]+)/);
  return m ? m[1] : "";
}

function loadAccounts() {
  var list = [];
  var raw = $prefs.valueForKey(K_ACCOUNTS);
  if (raw) {
    try { list = JSON.parse(raw) || []; } catch (e) { list = []; }
  }
  if (!Array.isArray(list)) list = [];
  return list.filter(function (a) { return a && a.ck && pinOf(a.ck); });
}

function saveAccounts(list) {
  $prefs.setValueForKey(JSON.stringify(list), K_ACCOUNTS);
}

// 同步到 QX 本地键 CookiesJD：格式 [{"cookie":"pt_key=...;pt_pin=...;"}]，内容没变不重复写
function syncCookiesJD(list) {
  var raw = JSON.stringify(list.map(function (a) { return { cookie: a.ck }; }));
  if ($prefs.valueForKey(K_COOKIES_JD) === raw) return;
  $prefs.setValueForKey(raw, K_COOKIES_JD);
  console.log("[jd_cookie] CookiesJD synced, accounts=" + list.length);
}

function saveCapture(ck) {
  var pin = pinOf(ck);
  var list = loadAccounts();
  var entry = { pin: pin, ck: ck, t: Date.now() };
  var idx = -1;
  for (var i = 0; i < list.length; i++) {
    if (pinOf(list[i].ck) === pin) { idx = i; break; }
  }
  var isNew = idx < 0;
  if (!isNew) {
    list[idx] = entry;
  } else {
    list.push(entry);
    if (list.length > MAX_ACCOUNTS) list = list.slice(list.length - MAX_ACCOUNTS);
  }
  saveAccounts(list);
  syncCookiesJD(list);
  return { list: list, isNew: isNew };
}

function accountsSig(list) {
  return list.map(function (a) { return (a.ck || ""); }).join("\n");
}

function qlHeaders() {
  return { "Content-Type": "application/json", "Authorization": "Bearer " + QL_TOKEN };
}

function uploadAll(list) {
  var sig = accountsSig(list);
  var value = list.map(function (a) { return a.ck; }).join("\n");
  $task.fetch({
    url: QL_BASE + "/api/envs", method: "PUT", headers: qlHeaders(),
    body: JSON.stringify({ id: ENV_ID, name: ENV_NAME, value: value })
  }).then(function (r1) {
    if (r1.statusCode !== 200) throw new Error("env " + ENV_NAME + " HTTP " + r1.statusCode);
    return $task.fetch({
      url: QL_BASE + "/api/crons/run", method: "PUT", headers: qlHeaders(),
      body: JSON.stringify([TASK_ID])
    });
  }).then(function () {
    $prefs.setValueForKey(sig, K_UPLOADED);
    var pins = list.map(function (a) { return a.pin; }).join("、");
    $notify("京东 Cookie 已补传", "✅ 已写入青龙 JD_COOKIE（" + list.length + " 个账号：" + pins + "）并触发签到", "");
    $done({});
  }, function (err) {
    console.log("[jd_cookie] upload/trigger failed: " + (err && err.message ? err.message : err));
    // 连不上青龙（不在家 / token 过期等）：静默，下次任务或回家联网时自动重试
    $done({});
  });
}

if (typeof $request !== "undefined") {
  // ===== 抓包模式：只存本地，立刻放行请求 =====
  try {
    var hdr = $request.headers || {};
    var ck = "";
    for (var k in hdr) {
      if (k.toLowerCase() === "cookie") { ck = hdr[k]; break; }
    }
    var mk = ck.match(/pt_key=([^;]+)/);
    var mp = ck.match(/pt_pin=([^;]+)/);
    console.log("[jd_cookie] capture host=" + ((($request.url || "").split("/")[2]) || "") + " hasPtKey=" + !!mk + " hasPtPin=" + !!mp);
    if (mk && mp) {
      var cookie = "pt_key=" + mk[1] + ";pt_pin=" + mp[1] + ";";
      var before = loadAccounts();
      var oldOne = "";
      for (var i = 0; i < before.length; i++) {
        if (pinOf(before[i].ck) === mp[1]) { oldOne = before[i].ck; break; }
      }
      if (oldOne !== cookie) {
        var r = saveCapture(cookie);
        console.log("[jd_cookie] saved accounts=" + r.list.length + " isNew=" + r.isNew + " pin=" + mp[1]);
        if (r.isNew) {
          $notify("京东 Cookie 已抓取", "已抓到账号：" + mp[1] + "（共 " + r.list.length + " 个账号）",
            "QX 本地任务「京东每日签到」「积分换话费」会直接用这份 Cookie");
        }
      } else {
        // 账号没变化也确保 CookiesJD 已同步（旧版升级后第一次抓包自动补齐）
        syncCookiesJD(before);
      }
    }
  } catch (e) {
    console.log("[jd_cookie] capture error: " + e);
  }
  $done({});
} else {
  // ===== 定时 / 手动 / 网络变化 补传模式（仅当填了 QL_BASE + QL_TOKEN 才启用） =====
  var list = loadAccounts();
  if (list.length > 0) syncCookiesJD(list);
  var sig = accountsSig(list);
  var uploaded = $prefs.valueForKey(K_UPLOADED) || "";
  var canUpload = !!(QL_BASE && QL_TOKEN);
  var need = list.length > 0 && sig !== uploaded && canUpload;
  console.log("[jd_cookie] task accounts=" + list.length + " needUpload=" + need + " canUpload=" + canUpload);
  if (need) {
    uploadAll(list);
  } else {
    $done();
  }
}
