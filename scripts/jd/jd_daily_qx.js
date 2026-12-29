/*
 * 京东每日签到（纯 QX 本地版）—— Quantumult X 定时任务脚本（分类：京东 jd/）
 *
 * 这个脚本做什么：
 *   读取 QX 本地保存的京东 Cookie（jd/jd_cookie_capture.js 抓的，$prefs 键 jd_cookie_accounts），
 *   在 QX 里直接调京东接口完成：京东 App 签到领京豆 + 逛首页领京豆。不经过青龙 / 路由器。
 *
 * 依赖：先装同目录的 jd/jd_cookie_capture.js（打开京东 App 时自动抓 pt_key + pt_pin 存本地）
 *
 * QX 配置：
 *   [task_local]
 *   3 9 * * * https://raw.githubusercontent.com/Abbott1991/Quantumult-X/main/scripts/jd/jd_daily_qx.js, tag=京东每日签到, enabled=true
 *
 * 说明：
 *   - 和青龙版 jd_daily.py 的实测可用部分一致：signBeanIndex → signBeanAct（签到）、
 *     beanHomeIconDoTask flag=0 → 等 2.5 秒 → flag=1（逛首页）
 *   - 「做任务赚京豆」链路长（每个任务要等 5~15 秒浏览 + 多次请求），容易超过 QX 任务时限，
 *     没放进 QX 版；需要的话交给青龙版 jd_daily.py 跑
 *   - 支持多账号：jd_cookie_accounts 里有几个账号就依次跑几个
 */

const K_ACCOUNTS = "jd_cookie_accounts";
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 15_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.0 Mobile/15E148 Safari/604.1";
const APP_BUILD = "167728";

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

function pinOf(ck) {
  var m = (ck || "").match(/pt_pin=([^;]+)/);
  if (!m) return "未知账号";
  try { return decodeURIComponent(m[1]); } catch (e) { return m[1]; }
}

function genUuid() {
  var s = "";
  var hex = "0123456789abcdef";
  for (var i = 0; i < 16; i++) s += hex.charAt(Math.floor(Math.random() * 16));
  return s;
}

function sleep(ms) {
  return new Promise(function (res) { setTimeout(res, ms); });
}

function isOk(res) {
  return res && !res.error && (res.success || String(res.code) === "0");
}

function api(cookie, functionId, bodyObj) {
  var ts = String(Date.now());
  var uuid = genUuid();
  var url = "https://api.m.jd.com/client.action?functionId=" + functionId +
    "&appid=ld&client=android&clientVersion=11.0.0&networkType=wifi&osVersion=31&uuid=" + uuid + "&timestamp=" + ts;
  var form = "body=" + encodeURIComponent(JSON.stringify(bodyObj)) + "&build=" + APP_BUILD;
  var headers = {
    "User-Agent": UA,
    "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
    "Accept": "*/*",
    "Cookie": cookie,
    "Referer": "https://h5.m.jd.com/",
    "Origin": "https://h5.m.jd.com"
  };
  return $task.fetch({ url: url, method: "POST", headers: headers, body: form }).then(function (r) {
    try { return JSON.parse(r.body); } catch (e) { return { error: "解析返回失败: " + String(r.body).slice(0, 80) }; }
  }, function (err) {
    return { error: String(err && err.message ? err.message : err) };
  });
}

function runAccount(ck) {
  var pin = pinOf(ck);
  var msgs = [];
  var signBody = { "flag": "cp_sign", "version": 2, "channel": "签到领京豆" };
  return api(ck, "signBeanIndex", signBody).then(function () {
    return api(ck, "signBeanAct", signBody);
  }).then(function (act) {
    if (act.error) {
      msgs.push("签到异常:" + act.error);
    } else if (isOk(act)) {
      var d = act.data || {};
      msgs.push("签到:" + (d.beanNum || d.message || "成功"));
    } else {
      msgs.push("签到:" + (act.errorMessage || act.message || act.echo || "失败"));
    }
    return sleep(2000);
  }).then(function () {
    return api(ck, "beanHomeIconDoTask", { "flag": "0", "viewChannel": "myjd" });
  }).then(function () {
    return sleep(2500);
  }).then(function () {
    return api(ck, "beanHomeIconDoTask", { "flag": "1", "viewChannel": "AppHome" });
  }).then(function (r2) {
    if (r2.error) msgs.push("逛首页异常:" + r2.error);
    else if (isOk(r2) && !r2.errorCode) msgs.push("逛首页:OK");
    else if (r2.errorCode) msgs.push("逛首页:" + (r2.errorMessage || r2.errorCode));
    else msgs.push("逛首页:-");
    return "【" + pin + "】" + msgs.join(" | ");
  });
}

function main() {
  var list = loadAccounts();
  if (!list.length) {
    $notify("京东每日签到", "未找到本地京东 Cookie", "请先打开京东 App，用 jd_cookie_capture.js 抓到 Cookie 后再试");
    $done();
    return;
  }
  var results = [];
  var i = 0;
  function step() {
    if (i >= list.length) {
      var text = results.join("\n");
      console.log("[jd_daily_qx] " + text);
      $notify("京东每日签到", text);
      $done();
      return;
    }
    var ck = list[i].ck;
    i++;
    runAccount(ck).then(function (line) {
      results.push(line);
      return sleep(2000);
    }, function (e) {
      results.push("【" + pinOf(ck) + "】异常: " + String(e));
    }).then(step);
  }
  step();
}

main();
