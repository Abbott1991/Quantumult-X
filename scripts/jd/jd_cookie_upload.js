/*
 * 京东 Cookie 补传青龙 —— Quantumult X 定时任务脚本（公开模板）
 *
 * 作用：
 *   读取 jd_cookie_capture.js 抓到的京东 Cookie（QX 本地键 jd_cookie_accounts），
 *   在定时任务 / 连回家 Wi-Fi（event-network）/ 手动执行时，把最新 Cookie 写入青龙
 *   环境变量 JD_COOKIE（id=8），并触发青龙「京东每日签到」任务（cron id=3）。
 *
 * 注意：
 *   - 公开仓库版 QL_BASE / QL_TOKEN 留空，不会上传任何数据。
 *   - 实际使用时请把本文件复制到 QX 本地脚本目录，在本地副本里填入自己的青龙地址和 Token。
 *   - 切勿把填写了 QL_BASE / QL_TOKEN 的版本提交到公开仓库。
 *   - 内容没变不会重复上传/触发；不在家连不上青龙时静默失败，回家连上 Wi-Fi 或下次任务自动重试。
 *
 * QX 配置：
 *   [task_local]
 *   0,30 * * * * jd_cookie_upload.js, tag=京东Cookie补传, enabled=true
 *   event-network jd_cookie_upload.js, tag=京东Cookie补传-网络变化, enabled=true
 */

const QL_BASE = "";                     // 个人青龙地址，例如 http://192.168.192.34:5700；留空 = 不上传
const QL_TOKEN = "";                    // 个人青龙面板 Token；留空 = 不上传
const ENV_ID = 8;                       // 青龙环境变量 JD_COOKIE 的 id
const ENV_NAME = "JD_COOKIE";
const TASK_ID = 3;                      // 青龙「京东每日签到」任务 id
const K_ACCOUNTS = "jd_cookie_accounts";
const K_UPLOADED = "jd_cookie_uploaded"; // 上一次成功上传的快照，用于「没变就不传」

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
  return list.filter(function (a) {
    return a && a.ck && /pt_key=[^;]+/.test(a.ck) && /pt_pin=[^;]+/.test(a.ck);
  });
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
  }).then(function (r2) {
    if (r2.statusCode !== 200) throw new Error("cron " + TASK_ID + " HTTP " + r2.statusCode);
    $prefs.setValueForKey(sig, K_UPLOADED);
    var pins = list.map(function (a) { return a.pin || pinOf(a.ck); }).join("、");
    $notify("京东 Cookie 已补传", "✅ 已写入青龙 JD_COOKIE（" + list.length + " 个账号：" + pins + "）并触发签到", "");
    $done({});
  }, function (err) {
    console.log("[jd_upload] upload/trigger failed: " + (err && err.message ? err.message : err));
    // 连不上青龙（不在家 / token 过期等）：静默，下次任务或回家联网时自动重试
    $done({});
  });
}

var list = loadAccounts();
var sig = accountsSig(list);
var uploaded = $prefs.valueForKey(K_UPLOADED) || "";
var canUpload = !!(QL_BASE && QL_TOKEN);
var need = list.length > 0 && sig !== uploaded && canUpload;
console.log("[jd_upload] task accounts=" + list.length + " needUpload=" + need + " canUpload=" + canUpload);
if (need) {
  uploadAll(list);
} else {
  $done();
}