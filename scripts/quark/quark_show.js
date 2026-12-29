/*
 * 夸克签到参数查看页 —— Quantumult X script-echo-response 脚本
 *
 * 这个脚本做什么：
 *   在手机本地显示 quark_v5.js 抓到的夸克签到参数（query / UA），可一键复制。
 *   仅在本机 QX 内显示，不会上传到任何服务器。
 *
 * QX 配置：
 *   [rewrite_local]
 *   ^https?:\/\/drive-member\.quark\.cn\/__quark_saved__ url script-echo-response https://raw.githubusercontent.com/Abbott1991/Quantumult-X/main/scripts/quark/quark_show.js
 *
 * 用法：QX 开着 VPN 时，Safari 打开 https://drive-member.quark.cn/__quark_saved__
 */

function esc(s) {
  return String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function loadAccounts() {
  var list = [];
  var raw = $prefs.valueForKey("quark_sign_accounts");
  if (raw) {
    try { list = JSON.parse(raw) || []; } catch (e) { list = []; }
  }
  if (!Array.isArray(list)) list = [];
  if (!list.length) {
    var lq = $prefs.valueForKey("quark_sign_query") || "";
    var lu = $prefs.valueForKey("quark_sign_ua") || "";
    if (lq && lq.indexOf("kps=") >= 0) list = [{ q: lq, ua: lu }];
  }
  return list.filter(function (a) { return a && a.q; });
}

var list = loadAccounts();
var body = "";
if (!list.length) {
  body = "<p>手机里还没有存到参数。<br>请打开夸克 App → 网盘 → 签到页，让 QX 抓一次。</p>";
} else {
  body += "<p>手机本地已存 <b>" + list.length + "</b> 个账号。把下面每段分别复制到青龙「环境变量」里对应名字的值里。</p>";
  var slots = [
    { qn: "QUARK_QUERY", un: "QUARK_UA" },
    { qn: "QUARK_QUERY2", un: "QUARK_UA2" }
  ];
  for (var i = 0; i < list.length && i < slots.length; i++) {
    var s = slots[i];
    var qid = "q" + i, uid = "u" + i;
    body += "<div class='card'><h2>账号" + (i + 1) + "</h2>"
      + "<div class='lbl'>" + s.qn + "</div>"
      + "<textarea id='" + qid + "' readonly onclick=\"this.select()\">" + esc(list[i].q) + "</textarea>"
      + "<button onclick=\"cp('" + qid + "',this)\">复制 " + s.qn + "</button>"
      + "<div class='lbl'>" + s.un + "</div>"
      + "<textarea id='" + uid + "' readonly onclick=\"this.select()\">" + esc(list[i].ua || "") + "</textarea>"
      + "<button onclick=\"cp('" + uid + "',this)\">复制 " + s.un + "</button></div>";
  }
}

var html = "<!DOCTYPE html><html><head><meta charset='utf-8'>"
  + "<meta name='viewport' content='width=device-width,initial-scale=1'>"
  + "<title>夸克签到参数</title><style>"
  + "body{font-family:-apple-system,sans-serif;padding:14px;background:#f5f5f7;color:#111}"
  + "h1{font-size:20px}h2{font-size:16px;margin:0 0 8px}"
  + ".card{background:#fff;border-radius:12px;padding:12px;margin:12px 0;box-shadow:0 1px 4px rgba(0,0,0,.08)}"
  + ".lbl{font-size:13px;font-weight:600;margin:10px 0 4px;color:#333}"
  + "textarea{width:100%;height:92px;box-sizing:border-box;font-size:12px;border:1px solid #ddd;border-radius:8px;padding:8px;word-break:break-all}"
  + "button{margin-top:6px;padding:8px 14px;font-size:14px;border:0;border-radius:8px;background:#0a84ff;color:#fff}"
  + "</style></head><body><h1>夸克签到参数（仅本机显示）</h1>" + body
  + "<script>function cp(id,btn){var el=document.getElementById(id);el.select();el.setSelectionRange(0,el.value.length);"
  + "function ok(){btn.textContent='已复制 ✓';setTimeout(function(){btn.textContent='复制';},1500)}"
  + "if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(el.value).then(ok,function(){document.execCommand('copy');ok()})}"
  + "else{document.execCommand('copy');ok()}}"
  + "</script></body></html>";

$done({
  status: "HTTP/1.1 200 OK",
  headers: { "Content-Type": "text/html; charset=utf-8" },
  body: html
});
