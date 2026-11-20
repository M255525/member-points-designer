/* 會員點數制度設計：計算引擎（瀏覽器 window.MPD，node 可 require）
   改了這支檔案跑 node tools/test_engine.mjs */
(function(root){
'use strict';

var MODES = {cash:'折抵消費金額', gift:'兌換贈品'};
var ROUNDS = {floor:'每滿才給（未滿不計）', exact:'按比例給（可有小數點數）'};

function num(v, d){ v = Number(v); return isFinite(v) ? v : d; }
function clamp(v, lo, hi, d){ v = num(v, d); return Math.min(hi, Math.max(lo, v)); }

var BASE = {
  name:'方案 A', shop:'我的小店',
  // 店家營運
  aov:500, margin:50, tx:2000, memberShare:50,
  // 怎麼賺點
  earnSpend:100, earnPts:1, round:'floor',
  // 怎麼用點
  ptValue:1, mode:'cash', giftCost:40, minRedeem:30, capPct:50, expiry:12,
  // 加碼
  joinBonus:0, newMembers:100, bdayMult:1,
  tiers:[{name:'一般會員', minSpend:0, mult:1, share:100}],
  // 假設
  redeemRate:60, lift:5, fixedCost:0
};

// 店型範本：數字是虛構的假設值，只為示範，不是調查數據
var PRESETS = [
  {key:'cafe', label:'☕ 咖啡、早午餐', note:'客單價低、來店頻繁，點數門檻要低，讓客人幾次就換得到。', p:{shop:'晨光咖啡（範例）', aov:180, margin:62, tx:3200, memberShare:40, earnSpend:50, earnPts:1, ptValue:1, mode:'cash', minRedeem:25, capPct:100, expiry:12, joinBonus:10, newMembers:160, bdayMult:2, redeemRate:65, lift:6, fixedCost:990, tiers:[{name:'一般會員', minSpend:0, mult:1, share:100}]}},
  {key:'retail', label:'🛍 零售門市', note:'毛利較薄，回饋率要保守，折抵上限可以擋掉大額折抵。', p:{shop:'巷口選物店（範例）', aov:650, margin:38, tx:2400, memberShare:55, earnSpend:100, earnPts:1, ptValue:1, mode:'cash', minRedeem:60, capPct:30, expiry:12, joinBonus:30, newMembers:180, bdayMult:2, redeemRate:55, lift:4, fixedCost:1500, tiers:[{name:'一般會員', minSpend:0, mult:1, share:80}, {name:'VIP', minSpend:20000, mult:1.5, share:20}]}},
  {key:'beauty', label:'💇 美業、服務', note:'毛利高、熟客占比高，可以用等級倍數獎勵常客。', p:{shop:'微光髮廊（範例）', aov:1600, margin:65, tx:520, memberShare:75, earnSpend:100, earnPts:3, ptValue:1, mode:'cash', minRedeem:300, capPct:50, expiry:12, joinBonus:100, newMembers:35, bdayMult:2, redeemRate:70, lift:8, fixedCost:990, tiers:[{name:'一般會員', minSpend:0, mult:1, share:70}, {name:'金卡', minSpend:15000, mult:1.5, share:30}]}},
  {key:'ec', label:'🛒 電商網店', note:'會員多但不常回來，入會禮容易被拿來套利，要注意門檻。', p:{shop:'好物網店（範例）', aov:950, margin:45, tx:1800, memberShare:60, earnSpend:100, earnPts:1, ptValue:1, mode:'cash', minRedeem:100, capPct:20, expiry:12, joinBonus:100, newMembers:320, bdayMult:1, redeemRate:45, lift:5, fixedCost:0, tiers:[{name:'一般會員', minSpend:0, mult:1, share:75}, {name:'銀卡', minSpend:8000, mult:1.2, share:18}, {name:'金卡', minSpend:30000, mult:1.5, share:7}]}},
  {key:'edu', label:'📚 補教、課程', note:'單價高、購買次數少，點數適合換教材或贈品，效期可以長一點。', p:{shop:'小樹才藝教室（範例）', aov:8000, margin:55, tx:120, memberShare:90, earnSpend:1000, earnPts:10, ptValue:1, mode:'gift', giftCost:45, minRedeem:300, capPct:100, expiry:24, joinBonus:0, newMembers:15, bdayMult:1, redeemRate:50, lift:3, fixedCost:0, tiers:[{name:'一般學員', minSpend:0, mult:1, share:100}]}}
];

function cloneTiers(t){ return (Array.isArray(t) && t.length ? t : BASE.tiers).slice(0, 4).map(function(x){ return {name:String(x && x.name || '會員').slice(0, 12), minSpend:clamp(x && x.minSpend, 0, 1e9, 0), mult:clamp(x && x.mult, 0, 20, 1), share:clamp(x && x.share, 0, 100, 0)}; }); }

function newPlan(o){
  o = o || {};
  var p = {};
  Object.keys(BASE).forEach(function(k){ p[k] = o[k] === undefined ? BASE[k] : o[k]; });
  return normalize(p);
}
function normalize(p){
  var q = {
    name:String(p.name || '方案').slice(0, 20), shop:String(p.shop || '').slice(0, 30),
    aov:clamp(p.aov, 0, 1e8, BASE.aov), margin:clamp(p.margin, 0, 100, BASE.margin), tx:clamp(p.tx, 0, 1e8, BASE.tx), memberShare:clamp(p.memberShare, 0, 100, BASE.memberShare),
    earnSpend:clamp(p.earnSpend, 1, 1e8, BASE.earnSpend), earnPts:clamp(p.earnPts, 0, 1e6, BASE.earnPts), round:ROUNDS[p.round] ? p.round : 'floor',
    ptValue:clamp(p.ptValue, 0, 1e6, BASE.ptValue), mode:MODES[p.mode] ? p.mode : 'cash', giftCost:clamp(p.giftCost, 0, 100, BASE.giftCost),
    minRedeem:clamp(p.minRedeem, 0, 1e8, BASE.minRedeem), capPct:clamp(p.capPct, 0, 100, BASE.capPct), expiry:Math.round(clamp(p.expiry, 0, 60, BASE.expiry)),
    joinBonus:clamp(p.joinBonus, 0, 1e8, 0), newMembers:clamp(p.newMembers, 0, 1e8, 0), bdayMult:clamp(p.bdayMult, 1, 10, 1),
    tiers:cloneTiers(p.tiers),
    redeemRate:clamp(p.redeemRate, 0, 100, BASE.redeemRate), lift:clamp(p.lift, 0, 300, BASE.lift), fixedCost:clamp(p.fixedCost, 0, 1e8, 0)
  };
  return q;
}

// 每筆消費拿到的點數（基本等級、不含倍數）
function ptsPerTx(p){
  if(p.aov <= 0) return 0;
  var units = p.round === 'floor' ? Math.floor(p.aov / p.earnSpend + 1e-9) : p.aov / p.earnSpend;
  return units * p.earnPts;
}

// 逐月模擬：每月發出的點數是一批，兌換在之後的 span 個月平均發生；有效期到了，沒兌換的部分失效
function simulate(p, r, months){
  months = months || 24;
  var E = p.expiry, span = E > 0 ? E : 12, rr = p.redeemRate / 100, I = r.ptsMonth;
  var rows = [], cumI = 0, cumR = 0, cumX = 0;
  for(var t = 1; t <= months; t++){
    var red = 0, exp = 0;
    for(var c = 1; c < t; c++){
      var age = t - c;
      if(age >= 1 && age <= span) red += I * rr / span;
      if(E > 0 && age === E) exp += I * (1 - rr);
    }
    cumI += I; cumR += red; cumX += exp;
    var out = cumI - cumR - cumX;
    rows.push({m:t, issued:I, redeemed:red, expired:exp, outstanding:out, cost:red * p.ptValue * r.cf, liability:out * p.ptValue});
  }
  return rows;
}

function calc(p){
  p = normalize(p);
  var r = {p:p};
  var sh = p.tiers.reduce(function(a, t){ return a + t.share; }, 0);
  r.tierShareSum = sh;
  r.tierMult = sh > 0 ? p.tiers.reduce(function(a, t){ return a + t.share * t.mult; }, 0) / sh : 1;
  r.bday = 1 + (p.bdayMult - 1) / 12;
  r.ptsTx = ptsPerTx(p);
  r.memberTx = p.tx * p.memberShare / 100;
  r.memberSales = r.memberTx * p.aov;
  r.sales = p.tx * p.aov;
  r.baseRate = p.aov > 0 ? r.ptsTx * p.ptValue / p.aov : 0;                 // 基本等級每 1 元回饋的面額
  r.nominalRate = p.earnPts / p.earnSpend * p.ptValue;                    // 字面上的回饋率（不考慮未滿不計）
  r.effRate = r.baseRate * r.tierMult * r.bday;                           // 加上等級與生日倍數後
  r.ptsEarn = r.memberTx * r.ptsTx * r.tierMult * r.bday;
  r.ptsJoin = p.joinBonus * p.newMembers;
  r.ptsMonth = r.ptsEarn + r.ptsJoin;
  r.valMonth = r.ptsMonth * p.ptValue;
  r.cf = p.mode === 'gift' ? p.giftCost / 100 : 1;
  var rr = p.redeemRate / 100;
  r.pointCost = r.valMonth * rr * r.cf;                                   // 穩定後每月兌換成本
  r.joinCost = r.ptsJoin * p.ptValue * rr * r.cf;
  r.totalCost = r.pointCost + p.fixedCost;
  r.gp = r.memberSales * p.margin / 100;
  r.costPctSales = r.memberSales > 0 ? r.pointCost / r.memberSales : 0;
  r.costPctGP = r.gp > 0 ? r.pointCost / r.gp : (r.pointCost > 0 ? Infinity : 0);
  // 多賣出去的部分也會拿點數，所以每多賣 1 元，實際多賺 k 元
  r.k = p.margin / 100 - r.effRate * rr * r.cf;
  r.needSales = r.totalCost <= 0 ? 0 : r.k > 0 ? r.totalCost / r.k : Infinity;
  r.needLift = r.memberSales > 0 ? r.needSales / r.memberSales : (r.totalCost > 0 ? Infinity : 0);
  r.extraSales = r.memberSales * p.lift / 100;
  r.net = r.extraSales * r.k - r.totalCost;
  // 新會員要來幾次才能第一次用點數
  var gap = Math.max(0, p.minRedeem - p.joinBonus);
  r.visitsToFirst = gap === 0 ? 0 : r.ptsTx > 0 ? Math.ceil(gap / r.ptsTx - 1e-9) : Infinity;
  r.spendToFirst = isFinite(r.visitsToFirst) ? r.visitsToFirst * p.aov : Infinity;
  r.firstReward = p.minRedeem * p.ptValue;
  r.per100 = r.effRate * 100;
  r.sim = simulate(p, r, 24);
  r.year1Cost = r.sim.slice(0, 12).reduce(function(a, x){ return a + x.cost; }, 0) + p.fixedCost * 12;
  r.liab12 = r.sim[11].liability;
  r.expired12 = r.sim.slice(0, 12).reduce(function(a, x){ return a + x.expired; }, 0) * p.ptValue;
  r.health = diagnose(p, r);
  r.lights = {red:0, yellow:0, green:0};
  r.health.forEach(function(h){ r.lights[h.lv]++; });
  return r;
}

function pct(x, d){ return (x * 100).toFixed(d == null ? 1 : d) + '%'; }
function money(x){ return isFinite(x) ? 'NT$' + Math.round(x).toLocaleString('en-US') : '—'; }

// 健檢：門檻是自訂的經驗法則，只供參考
function diagnose(p, r){
  var H = [];
  function add(lv, key, title, msg, tip){ H.push({lv:lv, key:key, title:title, msg:msg, tip:tip || ''}); }
  if(Math.abs(r.tierShareSum - 100) > 0.01) add('red', 'tiers', '會員等級占比加起來不是 100%', '目前合計 ' + r.tierShareSum + '%，倍數是依比例加權平均算的，結果會失真。', '把各等級的「會員占比」調整成加總 100%。');
  if(r.ptsTx === 0 && p.earnPts > 0) add('red', 'zero', '一般消費拿不到點數', '客單價 ' + money(p.aov) + ' 還不到「每滿 ' + money(p.earnSpend) + '」，在未滿不計的規則下，大部分客人一點都拿不到。', '降低每幾元給點的門檻，或改成按比例給點。');
  else if(p.round === 'floor' && r.nominalRate > 0 && r.baseRate < r.nominalRate * 0.8) add('yellow', 'floor', '「未滿不計」吃掉不少回饋', '字面上是回饋 ' + pct(r.nominalRate) + '，但客單價 ' + money(p.aov) + ' 時實際只有 ' + pct(r.baseRate) + '，客人會覺得點數很難累積。', '把給點門檻調成客單價附近的整數，或改成按比例給點。');
  // 回饋感受
  if(r.effRate > 0 && r.per100 < 0.5) add('yellow', 'low', '回饋太少，客人感受不到', '每消費 100 元大約只回饋 ' + r.per100.toFixed(2) + ' 元。', '回饋率低時，可以改用「集滿換招牌品」這種看得見的獎勵，感受會比折抵小額現金好。');
  else if(r.effRate > 0) add('green', 'feel', '回饋感受', '每消費 100 元大約回饋 ' + r.per100.toFixed(2) + ' 元（實際回饋率 ' + pct(r.effRate, 2) + '）。');
  // 成本占毛利
  if(r.costPctGP >= 0.3) add('red', 'cost', '點數成本吃掉太多毛利', '預估兌換成本是會員毛利的 ' + (isFinite(r.costPctGP) ? pct(r.costPctGP) : '全部') + '。', '降低回饋率、提高兌換門檻、改成兌換成本較低的贈品，或設定單筆折抵上限。');
  else if(r.costPctGP >= 0.15) add('yellow', 'cost', '點數成本占毛利偏高', '預估兌換成本是會員毛利的 ' + pct(r.costPctGP) + '。', '確認會員真的會因此多來消費；如果只是把原本的客人變便宜，就是純成本。');
  else if(r.pointCost > 0) add('green', 'cost', '點數成本占毛利', '預估兌換成本是會員毛利的 ' + pct(r.costPctGP) + '，在可以承受的範圍。');
  // 打平
  if(!isFinite(r.needLift)) add('red', 'lift', '多賣也補不回來', '回饋率已經高過毛利率，賣越多點數成本越高。', '回饋率一定要低於毛利率，通常只占毛利的一小部分。');
  else if(r.needLift > 0.15) add('red', 'lift', '要多賣很多才打平', '會員消費要比現在多 ' + pct(r.needLift) + '，才補得回點數與系統費用。', '先用較低的回饋率試辦 3 個月，看會員回購有沒有真的增加。');
  else if(r.needLift > 0.05) add('yellow', 'lift', '打平門檻', '會員消費要多 ' + pct(r.needLift) + ' 才打平。', '用 POS 或會員系統追蹤會員回購率，3 個月後回頭檢查。');
  else if(r.totalCost > 0) add('green', 'lift', '打平門檻', '會員消費只要多 ' + pct(r.needLift) + ' 就能打平。');
  // 第一次兌換
  if(!isFinite(r.visitsToFirst)) add('red', 'first', '永遠換不到', '照目前規則，一般消費拿不到點數，自然也沒辦法兌換。');
  else if(r.visitsToFirst > 12) add('red', 'first', '要太久才能第一次兌換', '新會員大約要消費 ' + r.visitsToFirst + ' 次（約 ' + money(r.spendToFirst) + '）才第一次用得到點數，多數人會在這之前放棄。', '降低最低兌換點數，或用入會禮點數讓新會員更快換到第一次。');
  else if(r.visitsToFirst > 6) add('yellow', 'first', '第一次兌換有點遠', '新會員大約要消費 ' + r.visitsToFirst + ' 次才第一次用得到點數。', '常見做法是讓客人 3～5 次內就有第一次獎勵，養成習慣。');
  else add('green', 'first', '第一次兌換', r.visitsToFirst === 0 ? '新會員一加入就能使用點數。' : '新會員大約消費 ' + r.visitsToFirst + ' 次就能第一次使用點數。');
  // 效期
  if(p.expiry === 0) add('yellow', 'expiry', '點數沒有期限', '沒兌換的點數會一直累積成負債，一年後帳上大約有 ' + money(r.liab12) + ' 面額的點數。', '多數店家設 12～24 個月效期，並在到期前提醒客人。');
  else if(p.expiry < 6) add('yellow', 'expiry', '效期太短', p.expiry + ' 個月就過期，容易讓客人覺得被占便宜、引起客訴。', '效期至少 6 個月，並在到期前主動提醒。');
  else add('green', 'expiry', '點數效期', p.expiry + ' 個月，一年後帳上大約有 ' + money(r.liab12) + ' 面額的點數還沒兌換。');
  // 入會禮
  if(p.joinBonus > 0 && p.joinBonus * p.ptValue * r.cf > p.aov * p.margin / 100) add('red', 'join', '入會禮比一筆消費的毛利還高', '入會禮價值 ' + money(p.joinBonus * p.ptValue) + '，一筆平均消費的毛利只有 ' + money(p.aov * p.margin / 100)  + '，容易被重複註冊套利。', '入會禮改成「首次消費後才發」，或降低點數。');
  // 折抵上限
  if(p.mode === 'cash' && p.capPct >= 100 && p.margin < 40 && r.firstReward > p.aov * 0.5) add('yellow', 'cap', '沒有折抵上限', '毛利率 ' + p.margin + '% 時，一次全額折抵可能讓單筆交易賠錢。', '設定單筆最多折抵消費金額的 20～50%。');
  return H;
}

// 會員權益說明草稿（規則式）
function termsText(p, r){
  var L = [], n = 1, ch = '一二三四五六七八';
  function h(t){ L.push(''); L.push(ch[n - 1] + '、' + t); n++; }
  L.push('【' + (p.shop || '本店') + '　會員點數辦法（草稿）】');
  h('集點方式');
  L.push('・每消費滿 NT$' + p.earnSpend + ' 可獲得 ' + p.earnPts + ' 點' + (p.round === 'floor' ? '（未滿 NT$' + p.earnSpend + ' 的部分不計點）' : '（依消費金額按比例計點）') + '，以實際付款金額計算。');
  var up = p.tiers.filter(function(t){ return t.mult !== 1; });
  if(p.tiers.length > 1) L.push('・會員等級：' + p.tiers.map(function(t){ return t.name + (t.minSpend > 0 ? '（年消費滿 NT$' + Math.round(t.minSpend).toLocaleString('en-US') + '）' : '') + (t.mult !== 1 ? '點數 ' + t.mult + ' 倍' : ''); }).join('；') + '。');
  else if(up.length) L.push('・會員點數 ' + up[0].mult + ' 倍。');
  if(p.bdayMult > 1) L.push('・生日當月消費，點數 ' + p.bdayMult + ' 倍。');
  if(p.joinBonus > 0) L.push('・新加入會員贈送 ' + p.joinBonus + ' 點。');
  h('點數使用');
  if(p.mode === 'cash'){
    L.push('・每 1 點可折抵 NT$' + p.ptValue + '，累積滿 ' + p.minRedeem + ' 點即可使用' + (p.capPct < 100 ? '，單筆最多折抵消費金額的 ' + p.capPct + '%' : '') + '。');
  } else {
    L.push('・累積滿 ' + p.minRedeem + ' 點可兌換指定贈品（品項以店內公告為準）。');
  }
  L.push('・點數不得兌換現金、不得轉讓或合併。');
  h('點數效期');
  L.push(p.expiry > 0 ? '・點數自取得日起 ' + p.expiry + ' 個月內有效，逾期自動失效；到期前將以簡訊或 LINE 通知。' : '・點數沒有使用期限。');
  h('退貨與異常');
  L.push('・退貨或取消交易時，扣回該筆消費所獲得的點數；已使用點數折抵的部分依退貨金額比例處理。');
  L.push('・以不正當方式取得點數（例如重複註冊）者，本店得取消該點數。');
  h('辦法調整');
  L.push('・本辦法如有調整，將於生效前在店內及官方網站／社群公告，已取得的點數依原規定使用。');
  L.push('');
  L.push('※ 本草稿由「會員點數制度設計」工具依你設定的規則自動產生，正式公告前請自行檢查，必要時請教法律或會計專業。');
  return L.join('\n');
}

function summary(p, r){
  return [
    '店名：' + (p.shop || '（未填）'),
    '平均客單價 NT$' + p.aov + '、毛利率 ' + p.margin + '%、每月 ' + p.tx + ' 筆交易，其中 ' + p.memberShare + '% 是會員消費',
    '集點：每滿 NT$' + p.earnSpend + ' 得 ' + p.earnPts + ' 點（' + ROUNDS[p.round] + '）',
    '用點：' + (p.mode === 'cash' ? '1 點折 NT$' + p.ptValue + '，滿 ' + p.minRedeem + ' 點可用，單筆最多折 ' + p.capPct + '%' : '滿 ' + p.minRedeem + ' 點換贈品（贈品成本約為面額的 ' + p.giftCost + '%）'),
    '效期：' + (p.expiry ? p.expiry + ' 個月' : '不過期'),
    '會員等級：' + p.tiers.map(function(t){ return t.name + ' ' + t.mult + ' 倍（占 ' + t.share + '%）'; }).join('、'),
    (p.bdayMult > 1 ? '生日當月 ' + p.bdayMult + ' 倍；' : '') + (p.joinBonus ? '入會禮 ' + p.joinBonus + ' 點' : '無入會禮'),
    '試算結果：實際回饋率 ' + pct(r.effRate, 2) + '、點數成本占會員毛利 ' + (isFinite(r.costPctGP) ? pct(r.costPctGP) : '超過 100%') + '、新會員約 ' + (isFinite(r.visitsToFirst) ? r.visitsToFirst : '∞') + ' 次可第一次兌換'
  ].join('\n');
}

function aiPrompt(p, r){
  return '我是一家小店的老闆，正在設計會員點數制度。以下是我的規則與試算結果：\n\n' + summary(p, r) +
    '\n\n請幫我：\n1. 用親切、口語的繁體中文（台灣用語），寫一段給客人看的「會員權益說明」，150 字以內，適合放在店內立牌或 LINE 官方帳號。\n2. 想 3 個好記的會員方案名稱。\n3. 從客人的角度，指出這套規則可能讓人覺得麻煩或吃虧的地方。\n\n請不要更改任何數字與規則；如果你覺得規則有問題，請另外列出建議，不要直接改寫進說明裡。';
}

var API = {MODES:MODES, ROUNDS:ROUNDS, BASE:BASE, PRESETS:PRESETS, newPlan:newPlan, normalize:normalize, ptsPerTx:ptsPerTx, simulate:simulate, calc:calc, diagnose:diagnose, termsText:termsText, summary:summary, aiPrompt:aiPrompt, money:money, pct:pct};
if(typeof module !== 'undefined' && module.exports) module.exports = API; else root.MPD = API;
})(this);
