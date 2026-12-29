/*
 * 阿里云盘每日签到 —— Quantumult X 脚本（精简修复版，改写自 Sliverkiss 的 aliyun.js 思路）
 *
 * 修复原脚本日志里的几个问题：
 *  1) 账号2 的 refresh_token 已失效时，原脚本仍提示「刷新成功」并且把存储里的 token 覆盖成空，
 *     之后报「not login」「Cannot destructure property 'signInCount'」；
 *     → 现在：先检查 access_token，失效就明确提示「登录失效，请重新抓取」，不会改动原有数据。
 *  2) 领取签到奖励返回里没有 result 时，原脚本直接取 result.description 报 TypeError；
 *     → 现在：result 不存在时只显示接口返回的 message/code，不报错。
 *  3) 去掉容易出错且会往相册备份里塞随机占位文件的「时光设备间备份 / 好运瓶 / 补签卡 / 周五会员日」等杂项，
 *     只保留：刷新 token → 签到 → 尝试领取今日签到奖励 → 通知。
 *  4) 抓包模式（获取 token）先校验换到的 access_token 有效才保存。
 *  5) 自动清理没有 refresh_token 的空占位条目（例如旧版留下的 {}），只有一个阿里云账号时不会再多提示一个「账号2」。
 *  6) 通知文本按「账号 / 签到 / 今日奖励 / 领奖」每项一行，不再挤成一行。
 *
 * 安装（QX 配置）：
 *  [rewrite_local]
 *  ^https:\/\/(auth|aliyundrive)\.alipan\.com\/v2\/account\/token url script-request-body https://raw.githubusercontent.com/Abbott1991/Quantumult-X/main/scripts/aliyun/aliyun_sign_qx.js
 *  [task_local]
 *  0 9 * * * https://raw.githubusercontent.com/Abbott1991/Quantumult-X/main/scripts/aliyun/aliyun_sign_qx.js, tag=阿里云签到, enabled=true
 *  [MITM] hostname 里保留 auth.alipan.com, auth.aliyundrive.com
 *
 * 说明：数据沿用原来的 aliyun_data（QX 本地存储），原有账号无需重新抓；失效的账号重新抓一次即可。
 */

const K_DATA = "aliyun_data";
const TOKEN_URL = "https://auth.aliyundrive.com/v2/account/token";
const SIGN_LIST_URL = "https://member.aliyundrive.com/v2/activity/sign_in_list";
const SIGN_REWARD_URL = "https://member.aliyundrive.com/v1/activity/sign_in_reward?_rx-s=mobile";

console.log("[aliyun_sign_qx] loaded, capture=" + (typeof $request !== "undefined"));

function parseJson(s) {
  try { return JSON.parse(s); } catch (e) { return null; }
}

function loadAccounts() {
  var raw = $prefs.valueForKey(K_DATA);
  var list = [];
  if (raw) {
    var j = parseJson(raw);
    if (Array.isArray(j)) list = j;
    else {
      try { var e = eval("(" + raw + ")"); if (Array.isArray(e)) list = e; } catch (err) {}
    }
  }
  // 只保留带 refresh_token 的账号；清理旧版留下的空壳（如 {}），避免多出一个「账号2」报错
  var valid = [];
  var dropped = 0;
  for (var i = 0; i < list.length; i++) {
    var x = list[i];
    if (x && typeof x === "object" && x.refresh_token) valid.push(x);
    else dropped++;
  }
  if (dropped > 0) {
    console.log("[aliyun_sign_qx] 已清理无效占位条目: " + dropped);
    saveAccounts(valid);
  }
  return valid;
}

function saveAccounts(list) {
  return $prefs.setValueForKey(JSON.stringify(list), K_DATA);
}

function postJson(url, headers, bodyObj, timeout) {
  var headersCopy = {};
  for (var k in (headers || {})) headersCopy[k] = headers[k];
  if (!headersCopy["Content-Type"] && !headersCopy["content-type"]) headersCopy["Content-Type"] = "application/json";
  var opt = {
    url: url,
    method: "POST",
    headers: headersCopy,
    body: JSON.stringify(bodyObj || {})
  };
  return $task.fetch(opt).then(function (r) {
    if (!r) throw new Error("网络请求无返回");
    if (r.statusCode && (r.statusCode < 200 || r.statusCode >= 300)) {
      var j = parseJson(r.body);
      if (j && (j.message || j.code)) throw new Error((j.message || j.code) + "（HTTP " + r.statusCode + "）");
      throw new Error("HTTP " + r.statusCode);
    }
    var data = parseJson(r.body);
    if (!data) throw new Error("返回不是 JSON");
    return data;
  });
}

function refreshToken(refreshTokenStr) {
  return postJson(TOKEN_URL, {}, {
    grant_type: "refresh_token",
    refresh_token: refreshTokenStr
  }).then(function (res) {
    if (!res || !res.access_token) {
      var reason = (res && (res.message || res.code)) || "refresh_token 无效或已过期";
      throw new Error(reason);
    }
    return res;
  });
}

function labelOf(entry, idx) {
  return "账号" + idx + (entry && entry.name ? " " + entry.name : "");
}

// ------------------------- 抓包模式：保存/更新 refresh_token -------------------------
function capture() {
  var body = parseJson(($request && $request.body) || "");
  var rt = body && body.refresh_token;
  if (!rt) {
    console.log("[aliyun_sign_qx] capture: 请求体里没有 refresh_token");
    $notify("阿里云盘", "未取到 refresh_token", "请重新登录阿里云盘 App 再试");
    $done({});
    return;
  }
  refreshToken(rt).then(function (res) {
    var list = loadAccounts();
    var name = res.nick_name || "";
    var device = res.device_id || "";
    var newRt = res.refresh_token || rt;
    var idx = -1;
    var existed = false;
    // 1) 同一账号（昵称+设备）已存在 → 更新
    if (name) {
      idx = list.findIndex(function (e) { return e && e.name === name && (e.device_id || "") === device; });
    }
    // 2) 同一个 refresh_token → 更新
    if (idx < 0) {
      idx = list.findIndex(function (e) { return e && e.refresh_token === rt; });
    }
    if (idx >= 0) existed = true;
    // 3) 旧版留下的空占位/坏数据 → 原位修复，不新增第 3 个账号
    if (idx < 0) {
      idx = list.findIndex(function (e) { return !e || !e.refresh_token || !e.name || !e.device_id; });
    }
    if (idx >= 0) {
      list[idx] = { name: name || list[idx].name || "未命名账号", refresh_token: newRt, device_id: device || list[idx].device_id || "" };
    } else {
      list.push({ name: name || "未命名账号", refresh_token: newRt, device_id: device });
    }
    saveAccounts(list);
    console.log("[aliyun_sign_qx] capture ok: name=" + (name || "?") + " accounts=" + list.length + " existed=" + existed);
    $notify("阿里云盘任务", "🎉" + (name || "账号") + (existed ? " 更新 token 成功!" : " 获取 token 成功!"), "已保存 " + list.length + " 个账号");
    $done({});
  }).catch(function (err) {
    var msg = (err && err.message) ? err.message : String(err);
    console.log("[aliyun_sign_qx] capture fail: " + msg);
    $notify("阿里云盘", "❌ 获取 token 失败", msg);
    $done({});
  });
}

// ------------------------- 任务模式：逐个账号签到 -------------------------
function signAccount(entry, idx) {
  var label = labelOf(entry, idx);
  if (!entry || !entry.refresh_token) {
    return Promise.resolve({ ok: false, text: label + "\n❌ 没有 refresh_token（请切到该账号重新登录/抓一次）" });
  }
  return refreshToken(entry.refresh_token).then(function (res) {
    // 刷新成功 → 回写新 token / 补齐昵称与设备号（只在拿到有效 access_token 时写）
    if (res.nick_name) entry.name = res.nick_name;
    if (res.device_id) entry.device_id = res.device_id;
    if (res.refresh_token) entry.refresh_token = res.refresh_token;
    return { res: res, label: labelOf(entry, idx) };
  }).then(function (ctx) {
    var res = ctx.res;
    var name = ctx.label;
    var auth = { "Authorization": "Bearer " + res.access_token, "Content-Type": "application/json" };
    return postJson(SIGN_LIST_URL, auth, {}).then(function (sr) {
      if (!sr || sr.success === false || !sr.result) {
        var reason = (sr && (sr.message || sr.code)) || "签到接口返回异常";
        throw new Error(reason);
      }
      var r = sr.result || {};
      var count = Number(r.signInCount || 0);
      var infos = r.signInInfos || r.signInLogs || [];
      var today = null;
      for (var i = 0; i < infos.length; i++) {
        if (Number(infos[i].day) === count) { today = infos[i]; break; }
      }
      var rewards = [];
      if (today && Array.isArray(today.rewards)) {
        for (var j = 0; j < today.rewards.length; j++) {
          var rw = today.rewards[j];
          if (rw && (rw.name || rw.description)) rewards.push(rw.name || rw.description);
        }
      }
      var signText = (r.isSignIn === true) ? "签到成功" : "今日已签到";
      var lines = [name, "✅ " + signText + "（累计 " + count + " 天）"];
      if (rewards.length) lines.push("🎁 今日奖励：" + rewards.join("、"));
      // 尝试领取今日签到奖励（失败/已领取都不影响签到结果，只把接口提示显示出来）
      return postJson(SIGN_REWARD_URL, auth, { signInDay: count }).then(function (rr) {
        if (rr && rr.result) {
          var got = rr.result.description || rr.result.name || "领取成功";
          lines.push("🎁 领奖：" + got);
        } else if (rr && (rr.message || rr.code)) {
          lines.push("ℹ️ 领奖提示：" + (rr.message || rr.code));
        }
        return { ok: true, text: lines.join("\n") };
      }).catch(function (e) {
        lines.push("⚠️ 领奖失败：" + ((e && e.message) || e));
        return { ok: true, text: lines.join("\n") };
      });
    });
  }).catch(function (err) {
    var msg = (err && err.message) ? err.message : String(err);
    var text;
    if (/login|AccessTokenInvalid|refresh_token|token|登录/i.test(msg)) {
      text = label + "\n❌ 登录失效（" + msg + "）\n→ 请切到该账号打开阿里云盘 App 重新抓一次";
    } else {
      text = label + "\n❌ 签到失败（" + msg + "）";
    }
    console.log("[aliyun_sign_qx] " + text);
    return { ok: false, text: text };
  });
}

function runTask() {
  var list = loadAccounts();
  var valid = list.filter(function (x) { return x && x.refresh_token; });
  if (!valid.length) {
    console.log("[aliyun_sign_qx] no accounts");
    $notify("阿里云盘签到", "手机里还没有可用的阿里云盘账号", "打开阿里云盘 App 并登录（QX 开着），让它抓一次 token");
    $done({});
    return;
  }
  console.log("[aliyun_sign_qx] accounts=" + list.length);
  var results = [];
  var i = 0;
  (function next() {
    if (i >= list.length) {
      var okCount = 0;
      for (var k = 0; k < results.length; k++) if (results[k].ok) okCount++;
      var body = results.map(function (r) { return r.text; }).join("\n\n");
      var title = "阿里云盘签到结果";
      var subtitle = (okCount === results.length ? "✅ " : "⚠️ ") + "成功 " + okCount + "/" + results.length + " 个账号";
      console.log("[aliyun_sign_qx] done: " + body.replace(/\n+/g, " | "));
      $notify(title, subtitle, body);
      $done({});
      return;
    }
    var idx = i + 1;
    var entry = list[i];
    i++;
    signAccount(entry, idx).then(function (res) {
      results.push(res);
      // 每处理完一个账号就把最新 token / 昵称写回（refresh_token 会轮换，登录失败时 entry 未被改动）
      saveAccounts(list);
      next();
    });
  })();
}

if (typeof $request !== "undefined") {
  capture();
} else {
  runTask();
}
