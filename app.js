/* 會員點數制度設計：畫面 */
(function(){
'use strict';
var D = window.MPD, PFX = 'mpd.';
function lsGet(k){ try{ return localStorage.getItem(PFX + k); }catch(e){ return null; } }
function lsSet(k, v){ try{ localStorage.setItem(PFX + k, v); }catch(e){} }
function lsDel(k){ try{ localStorage.removeItem(PFX + k); }catch(e){} }
function lsJson(k, d){ try{ var v = JSON.parse(lsGet(k)); return v == null ? d : v; }catch(e){ return d; } }
function $(id){ return document.getElementById(id); }
function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]; }); }
var money = D.money, pct = D.pct;
function nf(x, d){ return isFinite(x) ? Number(x).toLocaleString('en-US', {maximumFractionDigits:d == null ? 0 : d}) : '—'; }
function pctS(x, d){ return isFinite(x) ? pct(x, d) : '無法打平'; }
var ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
var standalone = window.matchMedia && matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
var LETTERS = 'ABC', TABS = [['rules', '① 規則設定'], ['cost', '② 成本與負債'], ['health', '③ 健檢'], ['compare', '④ 方案比較'], ['terms', '⑤ 權益說明']];

/* ---------- 狀態 ---------- */
function defaults(){ return {plans:[D.newPlan({name:'方案 A'})], cur:0}; }
function load(){
  var o = lsJson('state', null);
  if(!o || !Array.isArray(o.plans) || !o.plans.length) return defaults();
  var plans = o.plans.slice(0, 3).map(D.newPlan);
  return {plans:plans, cur:Math.max(0, Math.min(plans.length - 1, o.cur | 0))};
}
var S = load(), V = {tab:lsGet('tab') || 'rules', all:false}, viewOnly = false, saved = null;
if(!TABS.some(function(t){ return t[0] === V.tab; })) V.tab = 'rules';
function save(){ if(!viewOnly) lsSet('state', JSON.stringify(S)); }
function plan(){ return S.plans[S.cur]; }
function calc(i){ return D.calc(S.plans[i == null ? S.cur : i]); }
function cls(v, warn, bad){ return v >= bad ? 'bad' : v >= warn ? 'warn' : 'ok'; }

/* ---------- 集點卡 ---------- */
function cardSVG(p, r){
  var W = 640, H = 360, v = r.visitsToFirst, h = [];
  h.push('<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(cardLabel(p, r)) + '">');
  h.push('<defs><pattern id="fib" width="9" height="9" patternUnits="userSpaceOnUse"><circle cx="2" cy="3" r=".8" fill="#B8975E" opacity=".35"/><circle cx="7" cy="7" r=".6" fill="#8E6C3A" opacity=".25"/></pattern></defs>');
  h.push('<rect x="6" y="6" width="' + (W - 12) + '" height="' + (H - 12) + '" rx="22" fill="#D7BC8C"/><rect x="6" y="6" width="' + (W - 12) + '" height="' + (H - 12) + '" rx="22" fill="url(#fib)"/>');
  h.push('<rect x="20" y="20" width="' + (W - 40) + '" height="' + (H - 40) + '" rx="14" fill="none" stroke="#8E6C3A" stroke-width="1.5" stroke-dasharray="6 5" opacity=".6"/>');
  h.push('<circle cx="46" cy="46" r="9" fill="#F2EADB" stroke="#8E6C3A" stroke-width="1.5"/>');
  h.push('<text x="70" y="58" font-family="Noto Serif TC,serif" font-weight="900" font-size="27" fill="#3B2A1E">' + esc((p.shop || '我的小店').slice(0, 14)) + '</text>');
  h.push('<text x="70" y="84" font-size="15" fill="#5C4530" font-weight="700">會員集點卡　' + esc(p.name) + '</text>');
  h.push('<text x="70" y="110" font-size="14.5" fill="#5C4530">每消費滿 NT$' + nf(p.earnSpend) + ' 得 ' + nf(p.earnPts, 2) + ' 點　' + (p.mode === 'cash' ? '滿 ' + nf(p.minRedeem) + ' 點折 NT$' + nf(r.firstReward) : '滿 ' + nf(p.minRedeem) + ' 點換贈品') + '</text>');
  // 回饋率印章
  h.push('<g transform="translate(' + (W - 92) + ' 74) rotate(-14)"><circle r="46" fill="none" stroke="#C2372B" stroke-width="3.5"/><circle r="39" fill="none" stroke="#C2372B" stroke-width="1.2"/>' +
    '<text y="-10" text-anchor="middle" font-size="13" font-weight="900" fill="#C2372B">實際回饋</text><text y="16" text-anchor="middle" font-family="JetBrains Mono,monospace" font-size="20" font-weight="700" fill="#C2372B">' + (r.effRate * 100).toFixed(r.effRate < 0.1 ? 2 : 1) + '%</text></g>');
  if(!isFinite(v)){
    h.push('<text x="' + W / 2 + '" y="225" text-anchor="middle" font-size="20" font-weight="900" fill="#B4322A">照目前規則，一般消費拿不到點數</text>');
    h.push('<text x="' + W / 2 + '" y="255" text-anchor="middle" font-size="15" fill="#5C4530">客單價還不到「每滿 NT$' + nf(p.earnSpend) + '」的門檻</text>');
  } else {
    var n = Math.max(1, v), show = Math.min(n, 12), trunc = n > 12, cols = 6, rad = 31, gx = 92, x0 = 70 + rad, y0 = 178 + (show > 6 ? 0 : 34);
    for(var i = 0; i < show; i++){
      var cx = x0 + (i % cols) * gx, cy = y0 + Math.floor(i / cols) * 82, last = i === show - 1;
      var label = trunc && i === 10 ? '…' : last ? '' : String(trunc && i === 11 ? n : i + 1);
      if(last){
        h.push('<g transform="translate(' + cx + ' ' + cy + ') rotate(-8)"><circle r="' + (rad + 2) + '" fill="#C2372B"/><circle r="' + (rad - 4) + '" fill="none" stroke="#FFE9D9" stroke-width="1.5" stroke-dasharray="3 3"/>' +
          '<text y="-3" text-anchor="middle" font-size="15" font-weight="900" fill="#FFF4DF">' + (v === 0 ? '入會' : '第' + n + '次') + '</text><text y="15" text-anchor="middle" font-size="12.5" font-weight="700" fill="#FFF4DF">' + (p.mode === 'cash' ? '可折抵' : '換贈品') + '</text></g>');
      } else {
        h.push('<circle cx="' + cx + '" cy="' + cy + '" r="' + rad + '" fill="#F4E7CC" stroke="#8E6C3A" stroke-width="1.6" stroke-dasharray="' + (label === '…' ? '0' : '5 4') + '"/>');
        if(label !== '…') h.push('<text x="' + cx + '" y="' + (cy + 4) + '" text-anchor="middle" font-size="14" fill="#8E6C3A" font-weight="700" transform="rotate(' + ((i * 37) % 17 - 8) + ' ' + cx + ' ' + cy + ')">★</text><text x="' + cx + '" y="' + (cy + 24) + '" text-anchor="middle" font-family="JetBrains Mono,monospace" font-size="10.5" fill="#8E6C3A">' + label + '</text>');
        else h.push('<text x="' + cx + '" y="' + (cy + 6) + '" text-anchor="middle" font-size="22" fill="#8E6C3A" font-weight="900">…</text>');
      }
    }
  }
  h.push('<text x="' + (W - 34) + '" y="' + (H - 32) + '" text-anchor="end" font-size="12.5" fill="#6E5236">' + (p.expiry ? '點數 ' + p.expiry + ' 個月內有效' : '點數不過期') + '</text>');
  h.push('</svg>');
  return h.join('');
}
function cardLabel(p, r){
  if(!isFinite(r.visitsToFirst)) return '照目前規則，一般消費拿不到點數';
  return '集點卡：新會員大約消費 ' + r.visitsToFirst + ' 次可以第一次使用點數，實際回饋率 ' + pct(r.effRate, 2);
}

/* ---------- 畫面 ---------- */
function render(){
  var r = calc(), p = r.p;
  var h = '<div class="print-head"><h1>' + esc(p.shop || '我的小店') + '　會員點數制度試算</h1><div class="small">' + esc(p.name) + '・列印日期 ' + today() + '・會員點數制度設計工具</div></div>' +
    '<div class="bar"><h1><span class="seal">點</span>會員點數制度設計<small>點數送多少才不會賠？先算清楚，再推會員卡</small></h1>' +
    '<a class="ibtn noprint" href="manual.html">📖 操作手冊</a><button class="ibtn" data-act="print">🖨 列印</button><button class="ibtn" data-act="share">🔗 分享</button><button class="ibtn" data-act="settings" aria-label="常用設定">⚙</button></div>' +
    '<p class="warn-line">試算結果依你填的假設計算，只供規劃參考，不是會計或法律意見。<button data-act="warn">⚠ 使用警語</button></p>' +
    (viewOnly ? '<div class="viewbar"><span>👀 你正在看別人分享的方案，修改不會存檔。</span><button data-act="keepShared">存成我的方案</button><button data-act="leaveShared">離開</button></div>' : '') +
    '<div class="plans" id="plans"></div>' +
    '<section class="hero"><div class="cardwrap" id="card"></div><div class="sum" id="sum"></div></section>' +
    '<nav class="tabs" role="tablist">' + TABS.map(function(t){ return '<button role="tab" data-tab="' + t[0] + '" aria-selected="' + (V.tab === t[0]) + '">' + t[1] + '</button>'; }).join('') + '</nav>' +
    TABS.map(function(t){ return '<section class="panel" data-p="' + t[0] + '" id="panel-' + t[0] + '"' + (V.tab === t[0] ? '' : ' hidden') + '></section>'; }).join('') +
    '<footer class="foot">👤 創作者 Mark Tsai（蔡豐全）・<a href="manual.html">📖 操作手冊</a>・<a href="#" data-act="warn">⚠ 使用警語</a>' + (standalone ? '' : '・<a href="#" data-act="install">📲 加入主畫面</a>') +
    '<br><img src="https://visitor-badge.laobi.icu/badge?page_id=m255525.memberpointsdesigner" alt="訪客次數" height="20" loading="lazy" style="vertical-align:middle;margin-top:.4rem"></footer>';
  $('app').innerHTML = h;
  $('panel-rules').innerHTML = rulesHTML(p, r);
  refresh();
}
// 輸入時只更新規則表單以外的地方，保留游標
function refresh(){
  var r = calc(), p = r.p;
  renderPlans(); $('card').innerHTML = cardSVG(p, r) + '<p class="cardcap">' + capText(p, r) + '</p>';
  $('sum').innerHTML = sumHTML(p, r);
  var le = $('liveEarn'); if(le) le.innerHTML = liveEarn(p, r);
  var lu = $('liveUse'); if(lu) lu.innerHTML = liveUse(p, r);
  var lt = $('liveTier'); if(lt) lt.innerHTML = liveTier(p, r);
  $('panel-cost').innerHTML = costHTML(p, r);
  $('panel-health').innerHTML = healthHTML(p, r);
  $('panel-compare').innerHTML = compareHTML();
  $('panel-terms').innerHTML = termsHTML(p, r);
}
function capText(p, r){
  if(!isFinite(r.visitsToFirst)) return '⚠ 這張卡永遠集不滿：先到「規則設定」調整給點門檻。';
  if(r.visitsToFirst === 0) return '新會員<b>一加入就能使用</b>入會禮點數。';
  return '新會員大約要消費 <b>' + r.visitsToFirst + ' 次</b>（約 ' + money(r.spendToFirst) + '）才第一次用得到點數' + (p.joinBonus ? '（已算入會禮 ' + nf(p.joinBonus) + ' 點）' : '') + '。';
}
function renderPlans(){
  var h = S.plans.map(function(p, i){
    var L = D.calc(p).lights;
    return '<button class="ptab" data-plan="' + i + '" aria-pressed="' + (i === S.cur) + '">' + esc(p.name) + '<span class="lt" aria-label="紅燈 ' + L.red + '、黃燈 ' + L.yellow + '">' + rep('red', L.red) + rep('yellow', L.yellow) + '</span></button>';
  }).join('');
  if(S.plans.length < 3) h += '<button class="addp" data-act="newPlan">＋ 新方案</button><button class="addp" data-act="dupPlan">⧉ 複製這個方案</button>';
  if(S.plans.length > 1) h += '<button class="addp" data-act="delPlan">🗑 刪除這個方案</button>';
  $('plans').innerHTML = h;
  function rep(c, n){ var s = ''; for(var i = 0; i < Math.min(n, 4); i++) s += '<i style="background:' + (c === 'red' ? 'var(--bad)' : '#E3A82B') + '"></i>'; return s; }
}
function sumHTML(p, r){
  var feel = r.effRate > 0 && r.per100 < 0.5 ? 'warn' : 'ok';
  return '<h2>' + esc(p.name) + ' 的重點</h2><div class="kpi">' +
    '<div class="' + feel + '"><span>實際回饋率</span><b>' + pct(r.effRate, 2) + '</b><em>每消費 100 元回饋約 ' + r.per100.toFixed(2) + ' 元</em></div>' +
    '<div class="' + cls(r.costPctGP, .15, .3) + '"><span>點數成本占會員毛利</span><b>' + (isFinite(r.costPctGP) ? pct(r.costPctGP) : '＞100%') + '</b><em>每月約 ' + money(r.pointCost) + '</em></div>' +
    '<div class="' + cls(r.needLift, .05, .15) + '"><span>會員要多買多少才打平</span><b>' + pctS(r.needLift) + '</b><em>' + (isFinite(r.needSales) ? '每月多賣 ' + money(r.needSales) : '回饋率已高於毛利率') + '</em></div>' +
    '<div class="' + (p.expiry === 0 ? 'warn' : 'ok') + '"><span>12 個月後的點數負債</span><b>' + money(r.liab12) + '</b><em>還沒兌換的點數面額</em></div></div>' +
    '<div class="lightsum"><button data-tab="health">健檢 <span class="dot red"></span>' + r.lights.red + '　<span class="dot yellow"></span>' + r.lights.yellow + '　<span class="dot green"></span>' + r.lights.green + '</button></div>' +
    '<p class="note">假設兌換率 ' + p.redeemRate + '%、會員消費占全店 ' + p.memberShare + '%；這兩個數字對結果影響最大，請依你的實際狀況調整。</p>';
}

/* 規則設定 */
function fld(k, label, unit, hint, step){
  return '<label class="fld">' + label + '<div class="unit"><input type="number" inputmode="decimal" min="0" step="' + (step || 'any') + '" data-f="' + k + '" value="' + esc(plan()[k]) + '">' + (unit ? '<span>' + unit + '</span>' : '') + '</div>' + (hint ? '<small>' + hint + '</small>' : '') + '</label>';
}
function txt(k, label, hint){ return '<label class="fld">' + label + '<input type="text" maxlength="' + (k === 'shop' ? 30 : 20) + '" data-f="' + k + '" value="' + esc(plan()[k]) + '">' + (hint ? '<small>' + hint + '</small>' : '') + '</label>'; }
function seg(k, opts){ var v = plan()[k]; return '<div class="seg" role="group">' + Object.keys(opts).map(function(o){ return '<button data-set="' + k + '" data-val="' + o + '" aria-pressed="' + (v === o) + '">' + opts[o] + '</button>'; }).join('') + '</div>'; }
function rulesHTML(p, r){
  var gift = p.mode === 'gift';
  return '<div class="card"><h3><span class="no">1</span>店家與客人</h3><p class="small">先填平常的營業狀況，點數成本都是從這裡算出來的。<button class="addp" style="min-height:2.2rem;margin-left:.3rem" data-act="applyTpl">📋 套用店型範本</button></p><div class="row">' +
      txt('shop', '店名', '會印在集點卡和權益說明上') + txt('name', '方案名稱', '比較方案時用') +
      fld('aov', '平均客單價', '元', '一筆消費平均多少錢') + fld('margin', '毛利率', '%', '扣掉進貨或材料成本後剩下的比例') +
      fld('tx', '每月交易筆數', '筆', '全店一個月大約幾筆消費') + fld('memberShare', '會員消費占比', '%', '預計有多少比例的消費是會員') + '</div></div>' +
    '<div class="card"><h3><span class="no">2</span>怎麼賺點數</h3><div class="row">' +
      fld('earnSpend', '每消費滿', '元', '') + fld('earnPts', '可以得到', '點', '') +
      '<div class="fld">零頭怎麼算' + seg('round', D.ROUNDS) + '<small>多數 POS 是「每滿才給」，零頭不計</small></div></div><div class="live" id="liveEarn"></div></div>' +
    '<div class="card"><h3><span class="no">3</span>怎麼使用點數</h3><div class="row">' +
      '<div class="fld">點數用途' + seg('mode', D.MODES) + '<small>' + (gift ? '贈品的成本通常比面額低，負擔較輕' : '直接在結帳時扣錢，客人最有感') + '</small></div>' +
      fld('ptValue', gift ? '1 點的面額' : '1 點折抵', '元', gift ? '用來換算贈品的價值' : '') +
      (gift ? fld('giftCost', '贈品成本占面額', '%', '例如面額 100 元的贈品，進貨成本 40 元就填 40') : '') +
      fld('minRedeem', '最低使用點數', '點', '累積到幾點才可以用') +
      (gift ? '' : fld('capPct', '單筆最多折抵', '%', '占該筆消費金額，100 代表可全額折抵')) +
      fld('expiry', '點數效期', '個月', '填 0 代表不過期', 1) + '</div><div class="live" id="liveUse"></div></div>' +
    '<div class="card"><h3><span class="no">4</span>加碼與會員等級</h3><div class="row">' +
      fld('joinBonus', '入會禮', '點', '新會員加入就送') + fld('newMembers', '每月新會員', '人', '用來算入會禮成本') +
      fld('bdayMult', '生日當月點數', '倍', '1 代表不加碼') + '</div>' +
      '<div class="tw"><table class="tiers"><thead><tr><th>等級名稱</th><th>年消費門檻（元）</th><th>點數倍數</th><th>會員占比 %</th><th></th></tr></thead><tbody>' +
      p.tiers.map(function(t, i){ return '<tr><td><input type="text" maxlength="12" data-tier="' + i + '" data-tf="name" value="' + esc(t.name) + '" aria-label="等級名稱"></td><td><input type="number" min="0" data-tier="' + i + '" data-tf="minSpend" value="' + esc(t.minSpend) + '" aria-label="年消費門檻"></td><td><input type="number" min="0" step="0.1" data-tier="' + i + '" data-tf="mult" value="' + esc(t.mult) + '" aria-label="點數倍數"></td><td><input type="number" min="0" max="100" data-tier="' + i + '" data-tf="share" value="' + esc(t.share) + '" aria-label="會員占比"></td><td>' + (p.tiers.length > 1 ? '<button class="x" data-deltier="' + i + '" aria-label="刪除這個等級">✕</button>' : '') + '</td></tr>'; }).join('') +
      '</tbody></table></div>' + (p.tiers.length < 4 ? '<button class="addp" style="margin-top:.4rem" data-act="addTier">＋ 加一個等級</button>' : '') + '<div class="live" id="liveTier"></div></div>' +
    '<div class="card"><h3><span class="no">5</span>試算假設</h3><p class="small">這三個數字是你的預估，結果會跟著變。上線 3 個月後，記得用會員系統的實際數字回來調整。</p><div class="row">' +
      fld('redeemRate', '預估兌換率', '%', '發出去的點數，最後有多少會被用掉；沒用掉的會過期') +
      fld('lift', '預期會員多消費', '%', '有了點數之後，會員消費預計增加幾 %') +
      fld('fixedCost', '會員系統月費', '元', 'POS 會員模組、APP、簡訊通知等固定費用') + '</div></div>';
}
function liveEarn(p, r){
  if(r.ptsTx === 0) return '⚠ 客單價 ' + money(p.aov) + ' 的客人每次<b>拿不到點數</b>。';
  return '客單價 ' + money(p.aov) + ' 的客人每次可拿 <b>' + nf(r.ptsTx, 2) + ' 點</b>，基本回饋率 <b>' + pct(r.baseRate, 2) + '</b>' + (Math.abs(r.baseRate - r.nominalRate) > 1e-9 ? '（字面上是 ' + pct(r.nominalRate, 2) + '，差在零頭不計）' : '') + '。';
}
function liveUse(p, r){
  var s = p.mode === 'cash' ? '滿 ' + nf(p.minRedeem) + ' 點可折 <b>' + money(r.firstReward) + '</b>' : '滿 ' + nf(p.minRedeem) + ' 點換面額 <b>' + money(r.firstReward) + '</b> 的贈品（成本約 ' + money(r.firstReward * p.giftCost / 100) + '）';
  return s + '；' + capText(p, r);
}
function liveTier(p, r){
  var bad = Math.abs(r.tierShareSum - 100) > 0.01;
  return (bad ? '⚠ 會員占比合計 <b>' + nf(r.tierShareSum, 1) + '%</b>，要調成 100%。' : '') + '加權後平均倍數 <b>' + nf(r.tierMult, 2) + ' 倍</b>' + (p.bdayMult > 1 ? '，含生日加碼後整體約 <b>' + nf(r.tierMult * r.bday, 3) + ' 倍</b>' : '') + '，實際回饋率 <b>' + pct(r.effRate, 2) + '</b>。';
}

/* 成本與負債 */
function stat(label, val, em, c){ return '<div class="stat' + (c ? ' ' + c : '') + '"><span>' + label + '</span><b>' + val + '</b>' + (em ? '<em>' + em + '</em>' : '') + '</div>'; }
function costHTML(p, r){
  var rows = V.all ? r.sim : r.sim.slice(0, 12);
  return '<div class="card"><h3>每個月要花多少</h3><p class="small">「穩定後」是指點數兌換進入常態（效期過後）的每月數字；剛開始的幾個月點數還沒累積，成本會比較低。</p><div class="stats">' +
      stat('會員每月消費', money(r.memberSales), '全店 ' + money(r.sales)) +
      stat('每月發出點數', nf(r.ptsMonth) + ' 點', '面額 ' + money(r.valMonth) + (r.ptsJoin ? '，其中入會禮 ' + nf(r.ptsJoin) + ' 點' : '')) +
      stat('穩定後每月兌換成本', money(r.pointCost), '兌換率 ' + p.redeemRate + '%' + (p.mode === 'gift' ? '、贈品成本 ' + p.giftCost + '%' : '')) +
      stat('會員系統月費', money(p.fixedCost)) +
      stat('點數成本占會員毛利', isFinite(r.costPctGP) ? pct(r.costPctGP) : '＞100%', '占會員營收 ' + pct(r.costPctSales, 2), r.costPctGP >= .3 ? 'bad' : r.costPctGP < .15 ? 'good' : '') +
      stat('會員要多買多少才打平', pctS(r.needLift), isFinite(r.needSales) ? '每月多賣 ' + money(r.needSales) + '（含系統費）' : '回饋率已高於毛利率', !isFinite(r.needLift) || r.needLift > .15 ? 'bad' : '') +
      stat('若會員多消費 ' + p.lift + '%', (r.net >= 0 ? '+' : '') + money(r.net).replace('NT$-', '-NT$'), '每月淨效益（多賺的毛利 − 點數與系統成本）', r.net >= 0 ? 'good' : 'bad') +
      stat('第一年總成本', money(r.year1Cost), '兌換成本＋12 個月系統費') +
      stat('12 個月後點數負債', money(r.liab12), '還沒兌換的點數面額') +
      stat('第一年過期的點數', money(r.expired12), p.expiry ? '面額，過期就不用兌換' : '不過期，所以是 0') + '</div></div>' +
    '<div class="card"><h3>24 個月走勢</h3><div class="chart">' + chartSVG(r.sim) + '</div><div class="legend"><span><i style="background:#255A5E"></i>每月兌換成本</span><span><i style="background:#C2372B;height:3px"></i>未兌換點數負債（右軸）</span></div>' +
      '<div class="tw"><table class="data"><thead><tr><th>月份</th><th>發出點數</th><th>兌換點數</th><th>過期點數</th><th>未兌換點數</th><th>兌換成本</th><th>負債面額</th></tr></thead><tbody>' +
      rows.map(function(x){ return '<tr><td>第 ' + x.m + ' 個月</td><td>' + nf(x.issued) + '</td><td>' + nf(x.redeemed) + '</td><td>' + nf(x.expired) + '</td><td>' + nf(x.outstanding) + '</td><td>' + money(x.cost) + '</td><td>' + money(x.liability) + '</td></tr>'; }).join('') +
      '</tbody></table></div><div class="btns"><button class="btn alt" data-act="toggleAll">' + (V.all ? '只看前 12 個月' : '看完整 24 個月') + '</button><button class="btn alt" data-act="csv">⬇ 下載 CSV</button></div></div>';
}
function chartSVG(sim){
  var W = 720, H = 250, L = 64, R = 70, T = 16, B = 34, iw = W - L - R, ih = H - T - B;
  var mc = Math.max.apply(null, sim.map(function(x){ return x.cost; }).concat([1])), ml = Math.max.apply(null, sim.map(function(x){ return x.liability; }).concat([1]));
  var bw = iw / sim.length, h = ['<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="24 個月兌換成本與點數負債走勢">'];
  [0, .5, 1].forEach(function(f){ var y = T + ih * (1 - f); h.push('<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y + '" y2="' + y + '" stroke="#DCCBAE" stroke-dasharray="' + (f ? '3 4' : '0') + '"/><text x="' + (L - 6) + '" y="' + (y + 4) + '" text-anchor="end" font-size="11" fill="#255A5E">' + short(mc * f) + '</text><text x="' + (W - R + 6) + '" y="' + (y + 4) + '" font-size="11" fill="#C2372B">' + short(ml * f) + '</text>'); });
  sim.forEach(function(x, i){ var bh = ih * x.cost / mc; h.push('<rect x="' + (L + i * bw + bw * .18) + '" y="' + (T + ih - bh) + '" width="' + bw * .64 + '" height="' + bh + '" fill="#255A5E" rx="2"><title>第 ' + x.m + ' 個月兌換成本 ' + money(x.cost) + '</title></rect>'); if(x.m % 3 === 0 || x.m === 1) h.push('<text x="' + (L + i * bw + bw / 2) + '" y="' + (H - 12) + '" text-anchor="middle" font-size="11" fill="#7A6652">' + x.m + '月</text>'); });
  h.push('<polyline fill="none" stroke="#C2372B" stroke-width="2.5" points="' + sim.map(function(x, i){ return (L + i * bw + bw / 2).toFixed(1) + ',' + (T + ih * (1 - x.liability / ml)).toFixed(1); }).join(' ') + '"/>');
  h.push('</svg>');
  return h.join('');
  function short(v){ return v >= 1e6 ? (v / 1e6).toFixed(1) + 'M' : v >= 1e4 ? Math.round(v / 1e3) + 'k' : Math.round(v).toLocaleString('en-US'); }
}

/* 健檢 */
function healthHTML(p, r){
  var order = {red:0, yellow:1, green:2};
  var list = r.health.slice().sort(function(a, b){ return order[a.lv] - order[b.lv]; });
  return '<div class="card"><h3>制度健檢</h3><p class="small">紅燈要先處理，黃燈要留意。門檻是自行整理的經驗法則，不是法規或業界標準，請依你的生意判斷。</p><div class="hl">' +
    list.map(function(h){ return '<div class="hi ' + h.lv + '"><span class="lamp" aria-label="' + {red:'紅燈', yellow:'黃燈', green:'綠燈'}[h.lv] + '"></span><b>' + esc(h.title) + '</b><p>' + esc(h.msg) + '</p>' + (h.tip ? '<p class="tip">💡 ' + esc(h.tip) + '</p>' : '') + '</div>'; }).join('') + '</div></div>';
}

/* 方案比較 */
function compareHTML(){
  if(S.plans.length < 2) return '<div class="card"><h3>方案比較</h3><p>目前只有一個方案。想比較「回饋多一點」和「門檻低一點」哪個划算？按「⧉ 複製這個方案」改幾個數字，最多可以並排比較 3 個方案。</p><div class="btns"><button class="btn" data-act="dupPlan">⧉ 複製這個方案來比較</button></div></div>';
  var R = S.plans.map(function(p){ return D.calc(p); });
  var M = [
    ['集點規則', function(r){ return '每滿 ' + r.p.earnSpend + ' 元得 ' + r.p.earnPts + ' 點'; }],
    ['用點規則', function(r){ return (r.p.mode === 'cash' ? '1 點折 ' + r.p.ptValue + ' 元' : '換贈品') + '，滿 ' + r.p.minRedeem + ' 點'; }],
    ['效期', function(r){ return r.p.expiry ? r.p.expiry + ' 個月' : '不過期'; }],
    ['實際回饋率', function(r){ return pct(r.effRate, 2); }, function(r){ return r.effRate; }, 1],
    ['第一次兌換要幾次', function(r){ return isFinite(r.visitsToFirst) ? r.visitsToFirst + ' 次' : '換不到'; }, function(r){ return r.visitsToFirst; }, -1],
    ['每月兌換成本', function(r){ return money(r.pointCost); }, function(r){ return r.pointCost; }, -1],
    ['占會員毛利', function(r){ return isFinite(r.costPctGP) ? pct(r.costPctGP) : '＞100%'; }, function(r){ return r.costPctGP; }, -1],
    ['要多賣多少才打平', function(r){ return pctS(r.needLift); }, function(r){ return r.needLift; }, -1],
    ['假設下的每月淨效益', function(r){ return money(r.net).replace('NT$-', '-NT$'); }, function(r){ return r.net; }, 1],
    ['12 個月後負債', function(r){ return money(r.liab12); }, function(r){ return r.liab12; }, -1],
    ['健檢', function(r){ return '紅 ' + r.lights.red + '・黃 ' + r.lights.yellow + '・綠 ' + r.lights.green; }, function(r){ return r.lights.red * 10 + r.lights.yellow; }, -1]
  ];
  return '<div class="card"><h3>方案比較</h3><p class="small">★ 是該列表現最好的方案（回饋率越高客人越有感；成本、負債、打平門檻越低越好）。只比數字，客人的感受還是要實際測試。</p><div class="tw"><table class="data"><thead><tr><th>項目</th>' +
    S.plans.map(function(p, i){ return '<th>' + esc(p.name) + '</th>'; }).join('') + '</tr></thead><tbody>' +
    M.map(function(m){
      var best = null;
      if(m[2]){ var vals = R.map(m[2]).map(function(v){ return isFinite(v) ? v : (m[3] > 0 ? -Infinity : Infinity); }); var tgt = m[3] > 0 ? Math.max.apply(null, vals) : Math.min.apply(null, vals); if(vals.filter(function(v){ return v === tgt; }).length < vals.length) best = tgt; R._v = vals; }
      return '<tr><td class="t">' + m[0] + '</td>' + R.map(function(r, i){ return '<td>' + esc(m[1](r)) + (best !== null && R._v[i] === best ? ' ★' : '') + '</td>'; }).join('') + '</tr>';
    }).join('') + '</tbody></table></div></div>';
}

/* 權益說明 */
function termsHTML(p, r){
  return '<div class="card"><h3>會員權益說明（草稿）</h3><p class="small">依你設定的規則自動產生，可以直接複製後再修改。</p><pre class="terms" id="termsText">' + esc(D.termsText(p, r)) + '</pre>' +
    '<div class="btns"><button class="btn" data-act="copyTerms">📋 複製草稿</button><button class="btn alt" data-act="copyPrompt">🤖 複製 AI 潤飾提示詞</button><button class="btn alt" data-act="txt">⬇ 下載 .txt</button></div>' +
    '<p class="small">「AI 潤飾提示詞」可以貼到 ChatGPT、Gemini、Claude 等任何 AI，請它改寫成給客人看的說明；本工具不會把資料傳給任何 AI。</p>' +
    '<div class="legal"><b>正式公告前請注意</b><ul><li>點數若是客人付錢購買（例如儲值送點），可能涉及禮券或預付型商品的相關規定，請先向主管機關或法律專業確認。</li><li>會計上，發出的點數通常要估列為遞延收入或負債，記帳方式請洽會計師。</li><li>辦法要改動時，提前公告並讓已取得的點數照原規定使用，比較不會有爭議。</li></ul></div></div>';
}

/* ---------- 彈窗 ---------- */
function openModal(h){ $('modalBox').innerHTML = h; $('modal').classList.add('show'); $('modalBox').scrollTop = 0; var f = $('modalBox').querySelector('button,a,input'); if(f) f.focus(); }
function closeModal(){ $('modal').classList.remove('show'); }
var toastT;
function toast(m){ var o = document.querySelector('.toast'); if(o) o.remove(); var t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = m; document.body.appendChild(t); clearTimeout(toastT); toastT = setTimeout(function(){ t.remove(); }, 3000); }
var WARN_HTML = '<h2>⚠ 使用警語</h2><p><b>本工具是規劃用的試算，不是會計、稅務或法律意見。</b></p><ul>' +
  '<li>預估兌換率、會員消費占比、會員多消費幾 % 都是你自己的假設，結果會跟著大幅變動；上線後請用會員系統的實際數字回來檢查。</li>' +
  '<li>「每滿才給」以平均客單價估算每筆可得點數；實際每筆金額有高有低，結果是概估。</li>' +
  '<li>健檢的紅黃綠燈門檻是自行整理的經驗法則，不是法規或業界標準。</li>' +
  '<li>店型範本裡的店名與數字全部是虛構的假設值，不是調查數據。</li>' +
  '<li>點數若是客人付費購買或儲值取得，可能涉及禮券、預付型商品等規定；會計上點數通常要估列負債。正式實施前請洽主管機關、律師或會計師。</li>' +
  '<li>權益說明是草稿，請自行檢查後再公告。</li>' +
  '<li>資料只存在這台裝置的瀏覽器，不會上傳；「分享」會把方案內容放在網址裡，拿到網址的人都看得到。</li></ul>';
function showWarn(){ openModal(WARN_HTML + '<div class="vstack"><button class="btn" data-act="close">我知道了</button></div>'); }
function sec(id, title, val, body){ return '<details class="set-sec" data-sec="' + id + '"><summary><span class="sst">' + title + '</span><span class="ssv">' + esc(val) + '</span></summary><div class="set-body">' + body + '</div></details>'; }
function openSettings(){
  var xl = lsGet('fsize') === 'xl';
  openModal('<div class="bar"><h2 style="flex:1 1 0">⚙ 常用設定</h2><button class="ibtn" data-act="foldall">全部展開／收合</button></div>' +
    sec('data', '方案資料', S.plans.length + ' 個方案', '<p class="small">資料只存在這台裝置。換電腦或手機前先下載備份檔，再到新裝置還原。</p><div class="vstack"><button class="btn" data-act="backup">下載備份檔</button><button class="btn alt" data-act="restore">從備份檔還原</button><button class="btn alt" data-act="csv">下載目前方案的 CSV</button><button class="btn red" data-act="wipe">清除全部方案</button></div><input type="file" id="restoreFile" accept=".json,application/json" hidden>') +
    sec('view', '顯示', xl ? '大字' : '標準字', '<div class="vstack"><button class="btn' + (xl ? ' alt' : '') + '" data-fontsize="m">標準字</button><button class="btn' + (xl ? '' : ' alt') + '" data-fontsize="xl">大字</button></div>') +
    sec('about', '關於本工具', '', '<p>👤 創作者 Mark Tsai（蔡豐全）<br><a href="manual.html#creator">創作者資料與聯絡方式</a></p><div class="vstack"><a class="btn alt" href="manual.html">📖 操作手冊</a><button class="btn alt" data-act="warn">⚠ 使用警語</button>' +
      (standalone ? '' : '<button class="btn alt" data-act="install">📲 加入主畫面</button>') + '</div><p class="small" style="margin-top:.5rem">訪客數 <img src="https://visitor-badge.laobi.icu/badge?page_id=m255525.memberpointsdesigner" alt="訪客次數" height="20" loading="lazy" style="vertical-align:middle"></p>') +
    '<div class="vstack"><button class="btn" data-act="close">關閉</button></div>');
  var open = lsJson('fold', []);
  document.querySelectorAll('.set-sec').forEach(function(d){ d.open = open.indexOf(d.dataset.sec) >= 0; d.addEventListener('toggle', saveFold); });
  $('restoreFile').addEventListener('change', restoreFile);
}
function saveFold(){ var o = []; document.querySelectorAll('.set-sec').forEach(function(d){ if(d.open) o.push(d.dataset.sec); }); lsSet('fold', JSON.stringify(o)); }
function applyView(){ document.documentElement.dataset.fsize = lsGet('fsize') === 'xl' ? 'xl' : 'm'; }
function tplModal(mode){
  openModal('<h2>' + (mode === 'new' ? '＋ 新方案' : '📋 套用店型範本') + '</h2><p class="small">' + (mode === 'new' ? '從空白或店型範本開始。' : '會用範本的數字取代「' + esc(plan().name) + '」目前的設定（方案名稱保留）。') + '範本裡的店名與數字都是虛構的假設值。</p><div class="tpl">' +
    (mode === 'new' ? '<button data-tpl="" data-mode="new"><b>📄 空白方案</b><span>用預設值開始</span></button>' : '') +
    D.PRESETS.map(function(x){ return '<button data-tpl="' + x.key + '" data-mode="' + mode + '"><b>' + esc(x.label) + '</b><span>' + esc(x.note) + '</span></button>'; }).join('') +
    '</div><div class="vstack"><button class="btn alt" data-act="close">取消</button></div>');
}
function useTpl(key, mode){
  var x = D.PRESETS.filter(function(t){ return t.key === key; })[0];
  if(mode === 'new'){
    var name = '方案 ' + LETTERS[S.plans.length];
    S.plans.push(D.newPlan(Object.assign({}, x ? x.p : {shop:plan().shop}, {name:name})));
    S.cur = S.plans.length - 1;
  } else {
    S.plans[S.cur] = D.newPlan(Object.assign({}, x.p, {name:plan().name}));
  }
  save(); closeModal(); render(); toast(x ? '已套用「' + x.label.replace(/^\S+\s/, '') + '」範本' : '已新增空白方案');
}

/* ---------- 匯出、分享 ---------- */
function download(name, text, type){ var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], {type:type})); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); }, 500); }
function today(){ var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function csvText(){
  var p = plan(), r = calc(), q = function(v){ v = String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  var L = [['方案', p.name], ['店名', p.shop], ['實際回饋率', pct(r.effRate, 2)], ['穩定後每月兌換成本', Math.round(r.pointCost)], ['點數成本占會員毛利', isFinite(r.costPctGP) ? pct(r.costPctGP) : '>100%'], ['打平需多賣', pctS(r.needLift)], ['第一次兌換次數', isFinite(r.visitsToFirst) ? r.visitsToFirst : '換不到'], [], ['月份', '發出點數', '兌換點數', '過期點數', '未兌換點數', '兌換成本', '負債面額']].map(function(a){ return a.map(q).join(','); });
  r.sim.forEach(function(x){ L.push([x.m, x.issued.toFixed(2), x.redeemed.toFixed(2), x.expired.toFixed(2), x.outstanding.toFixed(2), Math.round(x.cost), Math.round(x.liability)].join(',')); });
  return '﻿' + L.join('\r\n');
}
function b64e(s){ return btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function b64d(s){ s = s.replace(/-/g, '+').replace(/_/g, '/'); while(s.length % 4) s += '='; return decodeURIComponent(escape(atob(s))); }
function shareURL(){ return location.href.split('#')[0] + '#s=' + b64e(JSON.stringify({v:1, cur:S.cur, plans:S.plans.map(D.normalize)})); }
function readShare(){
  var m = /[#&]s=([A-Za-z0-9_-]+)/.exec(location.hash); if(!m) return null;
  try{ var o = JSON.parse(b64d(m[1])); if(!Array.isArray(o.plans) || !o.plans.length) return null; var plans = o.plans.slice(0, 3).map(D.newPlan); return {plans:plans, cur:Math.max(0, Math.min(plans.length - 1, o.cur | 0))}; }catch(e){ return null; }
}
function copy(text, msg){
  var done = function(){ toast(msg); };
  if(navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fb); else fb();
  function fb(){ var ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); try{ document.execCommand('copy'); done(); }catch(e){ toast('複製失敗，請手動選取'); } ta.remove(); }
}
function restoreFile(ev){
  var file = ev.target.files[0]; if(!file) return;
  var fr = new FileReader();
  fr.onload = function(){
    try{
      var o = JSON.parse(fr.result);
      if(o.app !== 'member-points-designer' || !Array.isArray(o.plans) || !o.plans.length) throw 0;
      viewOnly = false; S = {plans:o.plans.slice(0, 3).map(D.newPlan), cur:0}; save(); closeModal(); render(); toast('已還原 ' + S.plans.length + ' 個方案');
    }catch(e){ toast('這不是本工具的備份檔'); }
  };
  fr.readAsText(file);
}

/* ---------- 事件 ---------- */
var ACT = {
  settings:openSettings, close:closeModal, warn:showWarn, print:function(){ window.print(); },
  foldall:function(){ var d = document.querySelectorAll('.set-sec'), any = Array.prototype.some.call(d, function(x){ return !x.open; }); d.forEach(function(x){ x.open = any; }); saveFold(); },
  newPlan:function(){ tplModal('new'); }, applyTpl:function(){ tplModal('apply'); },
  dupPlan:function(){ if(S.plans.length >= 3) return toast('最多 3 個方案'); var c = D.newPlan(JSON.parse(JSON.stringify(plan()))); c.name = '方案 ' + LETTERS[S.plans.length]; S.plans.push(c); S.cur = S.plans.length - 1; save(); render(); toast('已複製成「' + c.name + '」，改幾個數字來比較'); },
  delPlan:function(){ openModal('<h2>刪除「' + esc(plan().name) + '」？</h2><p>這個方案的設定會刪掉，無法復原。</p><div class="vstack"><button class="btn red" data-act="delYes">刪除</button><button class="btn alt" data-act="close">取消</button></div>'); },
  delYes:function(){ S.plans.splice(S.cur, 1); S.cur = Math.max(0, S.cur - 1); save(); closeModal(); render(); },
  // 新等級從第一個等級分走一部分占比，合計維持 100%，新等級一加就有作用
  addTier:function(){ var p = plan(); if(p.tiers.length >= 4) return; var t0 = p.tiers[0], give = Math.min(20, Math.max(0, Number(t0.share) || 0)); t0.share = (Number(t0.share) || 0) - give; p.tiers.push({name:['銀卡', '金卡', '鑽石'][p.tiers.length - 1] || '新等級', minSpend:10000 * p.tiers.length, mult:1 + .5 * p.tiers.length, share:give}); save(); $('panel-rules').innerHTML = rulesHTML(p, calc()); refresh(); toast('已新增等級，從「' + t0.name + '」分出 ' + give + '% 會員，可再調整'); },
  toggleAll:function(){ V.all = !V.all; refresh(); },
  csv:function(){ download('會員點數試算-' + (plan().shop || '我的小店') + '-' + plan().name + '-' + today() + '.csv', csvText(), 'text/csv;charset=utf-8'); },
  txt:function(){ download('會員點數辦法草稿-' + (plan().shop || '我的小店') + '.txt', D.termsText(plan(), calc()), 'text/plain;charset=utf-8'); },
  copyTerms:function(){ copy(D.termsText(plan(), calc()), '已複製權益說明草稿'); },
  copyPrompt:function(){ copy(D.aiPrompt(plan(), calc()), '已複製提示詞，可以貼到任何 AI'); },
  share:function(){ var u = shareURL(); copy(u, '已複製分享連結'); if(u.length > 1800) setTimeout(function(){ toast('連結比較長，有些通訊軟體可能會截斷'); }, 3100); },
  keepShared:function(){ openModal('<h2>存成我的方案？</h2><p>會用分享的 ' + S.plans.length + ' 個方案取代你這台裝置上原本的方案。</p><div class="vstack"><button class="btn" data-act="keepYes">取代並存檔</button><button class="btn alt" data-act="close">取消</button></div>'); },
  keepYes:function(){ viewOnly = false; saved = null; save(); history.replaceState(null, '', location.pathname + location.search); closeModal(); render(); toast('已存成你的方案'); },
  leaveShared:function(){ viewOnly = false; S = saved || load(); saved = null; history.replaceState(null, '', location.pathname + location.search); render(); toast('已回到你自己的方案'); },
  backup:function(){ download('會員點數方案備份-' + today() + '.json', JSON.stringify({app:'member-points-designer', v:1, saved:new Date().toISOString(), plans:S.plans.map(D.normalize)}, null, 1), 'application/json'); },
  restore:function(){ $('restoreFile').click(); },
  wipe:function(){ openModal('<h2>清除全部方案？</h2><p>所有方案的設定都會刪掉，無法復原。建議先下載備份檔。</p><div class="vstack"><button class="btn red" data-act="wipeYes">確定清除</button><button class="btn alt" data-act="close">取消</button></div>'); },
  wipeYes:function(){ lsDel('state'); viewOnly = false; S = defaults(); closeModal(); render(); toast('已清除'); },
  install:function(){
    var m = ios ? '請按 Safari 下方的「分享」圖示，選「加入主畫面」。' : '請按瀏覽器網址列右側的安裝圖示，或右上角選單的「安裝應用程式／加到主畫面」。';
    if(window._dp){ window._dp.prompt(); window._dp.userChoice.then(function(){ window._dp = null; }); }
    else openModal('<h2>📲 加入主畫面</h2><p>' + m + '</p><div class="vstack"><button class="btn" data-act="close">知道了</button></div>');
  }
};
document.addEventListener('click', function(ev){
  var el = ev.target.closest('[data-act],[data-tab],[data-plan],[data-set],[data-tpl],[data-deltier],[data-fontsize]');
  if(!el){ if(ev.target.id === 'modal') closeModal(); return; }
  var ds = el.dataset;
  if(ds.act){ if(el.tagName === 'A') ev.preventDefault(); if(ACT[ds.act]) ACT[ds.act](); return; }
  if(ds.tab){ V.tab = ds.tab; lsSet('tab', V.tab); document.querySelectorAll('.tabs button').forEach(function(b){ b.setAttribute('aria-selected', b.dataset.tab === V.tab); }); document.querySelectorAll('.panel').forEach(function(s){ s.hidden = s.dataset.p !== V.tab; }); if(el.closest('.sum')) $('panel-' + V.tab).scrollIntoView({behavior:'smooth', block:'start'}); return; }
  if(ds.plan != null){ S.cur = +ds.plan; save(); render(); return; }
  if(ds.set){ plan()[ds.set] = ds.val; save(); $('panel-rules').innerHTML = rulesHTML(plan(), calc()); refresh(); return; }
  if(ds.tpl != null){ useTpl(ds.tpl, ds.mode); return; }
  if(ds.deltier != null){ plan().tiers.splice(+ds.deltier, 1); save(); $('panel-rules').innerHTML = rulesHTML(plan(), calc()); refresh(); return; }
  if(ds.fontsize){ lsSet('fsize', ds.fontsize); applyView(); openSettings(); return; }
});
document.addEventListener('input', function(ev){
  var t = ev.target, ds = t.dataset, p = plan();
  if(ds.f){ p[ds.f] = t.type === 'number' ? (t.value === '' ? '' : Number(t.value)) : t.value; save(); refresh(); return; }
  if(ds.tier != null){ var tr = p.tiers[+ds.tier]; if(!tr) return; tr[ds.tf] = t.type === 'number' ? (t.value === '' ? 0 : Number(t.value)) : t.value; save(); refresh(); }
});
// 離開欄位時把空白或超出範圍的數字整理回合法值
document.addEventListener('change', function(ev){
  var t = ev.target;
  // 只有數值真的被修正時才重繪；否則重繪會把使用者正要點的按鈕換掉，那次點擊就不見了
  if(t.dataset.f && t.type === 'number'){ var k = t.dataset.f, n = D.normalize(plan()); if(plan()[k] !== n[k]){ plan()[k] = n[k]; t.value = n[k]; save(); refresh(); } }
});
document.addEventListener('keydown', function(e){ if(e.key === 'Escape' && $('modal').classList.contains('show')) closeModal(); });

/* ---------- 跑馬燈（工作區共用公告，不可關） ---------- */
function initMarquee(){
  var URL_ = "https://script.google.com/macros/s/AKfycbwKX0DNNbY8y4nf90BFTHtxgfqJcHHcZasRrgycl4QAe52_hkjMWSkYk4xOsqU-JPCROw/exec";
  var REFRESH = 20 * 60 * 1000, bar = $('marqueeBar'), track = $('marqueeTrack'), lastKey = null;
  function appendText(c, text){ var re = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, li = 0, m; while((m = re.exec(text))){ if(m.index > li) c.appendChild(document.createTextNode(text.slice(li, m.index))); var a = document.createElement('a'); a.href = m[2]; a.textContent = m[1]; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.style.color = 'inherit'; a.style.textDecoration = 'underline'; c.appendChild(a); li = re.lastIndex; } if(li < text.length) c.appendChild(document.createTextNode(text.slice(li))); }
  function renderM(items){
    if(!items || !items.length) return;
    var k = JSON.stringify(items); if(k === lastKey) return; lastKey = k; track.innerHTML = '';
    var fr = document.createDocumentFragment();
    function pass(){ items.forEach(function(it, i){ if(i > 0) fr.appendChild(document.createTextNode('　★　')); appendText(fr, String(it)); }); }
    pass(); fr.appendChild(document.createTextNode('　★　')); pass(); track.appendChild(fr);
    bar.classList.add('show'); document.body.classList.add('has-marquee');
    track.style.animationDuration = Math.max(track.scrollWidth / 2 / 60, 12) + 's';
  }
  function fetchM(){ fetch(URL_, {method:'POST', body:JSON.stringify({serial:''})}).then(function(r){ return r.json(); }).then(function(d){ if(d && Array.isArray(d.marquee) && d.marquee.length){ lsSet('marquee', JSON.stringify(d.marquee)); renderM(d.marquee); } }).catch(function(){}); }
  renderM(lsJson('marquee', [])); fetchM(); setInterval(fetchM, REFRESH);
}

window.addEventListener('beforeinstallprompt', function(e){ e.preventDefault(); window._dp = e; });
if('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('service-worker.js').catch(function(){});
(function(){ if(!window.MPD_WATERMARK) return; var w = document.createElement('div'); w.id = 'pdfWatermark'; w.setAttribute('aria-hidden', 'true'); w.innerHTML = '<img alt="" src="' + window.MPD_WATERMARK + '">'; document.body.appendChild(w); })();
var shared = readShare();
if(shared){ saved = S; S = shared; viewOnly = true; }
applyView(); render(); initMarquee();
if(!lsGet('warnSeen')){ lsSet('warnSeen', '1'); showWarn(); }
window._mpd = {render:render, calc:calc, csvText:csvText, shareURL:shareURL, get S(){ return S; }, get V(){ return V; }, get viewOnly(){ return viewOnly; }};
})();
