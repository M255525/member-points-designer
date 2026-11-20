// node tools/test_engine.mjs
import {createRequire} from 'node:module';
const require = createRequire(import.meta.url);
const M = require('../data.js');
let n = 0, bad = 0;
const near = (a, b, e = 1e-6) => a === b || Math.abs(a - b) <= e * Math.max(1, Math.abs(b));
function eq(name, got, want){ n++; const ok = typeof want === 'number' ? near(got, want) : JSON.stringify(got) === JSON.stringify(want); if(!ok){ bad++; console.log('✗', name, '\n  得到', got, '\n  應為', want); } }
function ok(name, cond, extra){ n++; if(!cond){ bad++; console.log('✗', name, extra === undefined ? '' : extra); } }

// ---------- 手算案例 1：每滿 100 得 1 點，1 點 1 元，客單價 180 ----------
let p = M.newPlan({aov:180, margin:60, tx:1000, memberShare:50, earnSpend:100, earnPts:1, round:'floor', ptValue:1, minRedeem:30, expiry:12, redeemRate:60, joinBonus:0, newMembers:0, bdayMult:1, fixedCost:0, lift:5});
let r = M.calc(p);
eq('未滿不計：每筆 1 點', r.ptsTx, 1);
eq('字面回饋率 1%', r.nominalRate, 0.01);
eq('實際回饋率 1/180', r.effRate, 1 / 180);
eq('會員消費額', r.memberSales, 500 * 180);
eq('每月發點', r.ptsMonth, 500);
eq('穩定後每月成本 500×60%', r.pointCost, 300);
eq('會員毛利', r.gp, 90000 * 0.6);
eq('成本占毛利', r.costPctGP, 300 / 54000);
eq('每多賣 1 元多賺', r.k, 0.6 - (1 / 180) * 0.6);
eq('打平需多賣', r.needSales, 300 / r.k);
eq('假設提升 5% 的淨效益', r.net, 90000 * 0.05 * r.k - 300);
eq('第一次兌換要 30 次', r.visitsToFirst, 30);
ok('30 次會亮紅燈', r.health.some(h => h.key === 'first' && h.lv === 'red'));
ok('未滿不計吃掉回饋會提醒', r.health.some(h => h.key === 'floor'));

// 按比例給點
r = M.calc(Object.assign({}, p, {round:'exact'}));
eq('按比例：每筆 1.8 點', r.ptsTx, 1.8);
eq('按比例：回饋率 1%', r.effRate, 0.01);
eq('按比例：第一次兌換 17 次', r.visitsToFirst, 17);

// ---------- 等級、生日、入會禮、贈品 ----------
p = M.newPlan({aov:1000, margin:50, tx:100, memberShare:100, earnSpend:100, earnPts:1, ptValue:1, round:'floor', mode:'gift', giftCost:40, minRedeem:100, expiry:0, redeemRate:50, joinBonus:50, newMembers:10, bdayMult:2, fixedCost:1000, lift:0,
  tiers:[{name:'一般', minSpend:0, mult:1, share:80}, {name:'金', minSpend:1, mult:2, share:20}]});
r = M.calc(p);
eq('加權等級倍數 1.2', r.tierMult, 1.2);
eq('生日係數 1+1/12', r.bday, 13 / 12);
eq('回饋率 1%×1.2×13/12', r.effRate, 0.01 * 1.2 * 13 / 12);
eq('發點＝消費點＋入會禮', r.ptsMonth, 100 * 10 * 1.2 * 13 / 12 + 500);
eq('贈品成本係數', r.cf, 0.4);
eq('每月兌換成本', r.pointCost, r.ptsMonth * 1 * 0.5 * 0.4);
eq('含系統費', r.totalCost, r.pointCost + 1000);
eq('入會禮讓第一次兌換變 5 次', r.visitsToFirst, 5);
eq('沒有提升就是淨損', r.net, -r.totalCost);
ok('不過期會提醒', r.health.some(h => h.key === 'expiry' && h.lv === 'yellow'));

// ---------- 模擬 ----------
p = M.newPlan({aov:100, margin:50, tx:100, memberShare:100, earnSpend:100, earnPts:1, ptValue:2, minRedeem:10, expiry:6, redeemRate:70, joinBonus:0, newMembers:0, bdayMult:1});
r = M.calc(p);
const S = r.sim;
eq('模擬 24 個月', S.length, 24);
eq('第 1 個月還沒有兌換', S[0].redeemed, 0);
eq('第 2 個月兌換 100×70%/6', S[1].redeemed, 100 * 0.7 / 6);
eq('第 7 個月起第一批過期 30', S[6].expired, 30);
eq('第 6 個月還沒過期', S[5].expired, 0);
eq('穩定後每月兌換 70 點', S[10].redeemed, 70);
eq('穩定後每月成本＝公式', S[10].cost, r.pointCost);
eq('穩定後未兌換點數', S[23].outstanding, S[22].outstanding);
for(const x of S){ const before = S.slice(0, x.m); const I = before.reduce((a, y) => a + y.issued, 0), R = before.reduce((a, y) => a + y.redeemed, 0), X = before.reduce((a, y) => a + y.expired, 0); if(!near(x.outstanding, I - R - X)){ ok('點數守恆 第' + x.m + '月', false); break; } }
ok('點數守恆', true);
eq('負債＝未兌換×面額', S[11].liability, S[11].outstanding * 2);
eq('第一年成本', r.year1Cost, S.slice(0, 12).reduce((a, x) => a + x.cost, 0));

// 不過期：兌換分 12 個月、永不過期
r = M.calc(Object.assign({}, p, {expiry:0}));
ok('不過期不會有失效', r.sim.every(x => x.expired === 0));
eq('不過期第 2 月兌換', r.sim[1].redeemed, 100 * 0.7 / 12);

// ---------- 健檢 ----------
r = M.calc(M.newPlan({aov:50, earnSpend:100, earnPts:1, round:'floor'}));
eq('客單價不到門檻：每筆 0 點', r.ptsTx, 0);
ok('拿不到點數亮紅燈', r.health.some(h => h.key === 'zero' && h.lv === 'red'));
eq('永遠換不到', r.visitsToFirst, Infinity);
r = M.calc(M.newPlan({aov:1000, margin:10, earnSpend:100, earnPts:20, ptValue:1, redeemRate:100}));
eq('回饋 20% 高於毛利 10%：補不回來', r.needLift, Infinity);
ok('補不回來亮紅燈', r.health.some(h => h.key === 'lift' && h.lv === 'red'));
ok('成本吃掉毛利亮紅燈', r.health.some(h => h.key === 'cost' && h.lv === 'red'));
r = M.calc(M.newPlan({tiers:[{name:'a', mult:1, share:50}, {name:'b', mult:2, share:30}]}));
ok('等級占比不是 100 亮紅燈', r.health.some(h => h.key === 'tiers' && h.lv === 'red'));
r = M.calc(M.newPlan({aov:300, margin:30, joinBonus:500, ptValue:1}));
ok('入會禮太高亮紅燈', r.health.some(h => h.key === 'join' && h.lv === 'red'));
r = M.calc(M.newPlan({expiry:3}));
ok('效期太短提醒', r.health.some(h => h.key === 'expiry' && h.lv === 'yellow'));
r = M.calc(M.newPlan({aov:2000, earnSpend:1000, earnPts:1, ptValue:1}));
ok('回饋太少提醒', r.health.some(h => h.key === 'low'));

// ---------- 正規化 ----------
p = M.newPlan({margin:150, memberShare:-5, earnSpend:0, expiry:7.6, mode:'x', round:'y', bdayMult:0, tiers:[]});
eq('毛利上限 100', p.margin, 100);
eq('占比下限 0', p.memberShare, 0);
eq('給點門檻至少 1 元', p.earnSpend, 1);
eq('效期取整數', p.expiry, 8);
eq('模式不明改折抵', p.mode, 'cash');
eq('進位不明改未滿不計', p.round, 'floor');
eq('生日倍數至少 1', p.bdayMult, 1);
eq('沒等級補一般會員', p.tiers.length, 1);
eq('等級最多 4 個', M.newPlan({tiers:Array.from({length:6}, () => ({name:'x', mult:1, share:10}))}).tiers.length, 4);

// ---------- 範本、文字 ----------
for(const x of M.PRESETS){
  const rr = M.calc(M.newPlan(x.p));
  ok('範本 ' + x.key + ' 等級占比 100', Math.abs(rr.tierShareSum - 100) < 1e-9, rr.tierShareSum);
  ok('範本 ' + x.key + ' 數字有限', isFinite(rr.effRate) && isFinite(rr.pointCost) && isFinite(rr.needLift), rr);
  ok('範本 ' + x.key + ' 沒有紅燈', rr.lights.red === 0, rr.health.filter(h => h.lv === 'red').map(h => h.title));
  ok('範本 ' + x.key + ' 標示範例', /範例/.test(x.p.shop));
}
p = M.newPlan(M.PRESETS[1].p); r = M.calc(p);
const T = M.termsText(p, r);
ok('辦法有店名', T.includes(p.shop));
ok('辦法寫出集點規則', T.includes('每消費滿 NT$100 可獲得 1 點'));
ok('辦法寫出等級', T.includes('VIP') && T.includes('1.5 倍'));
ok('辦法寫出效期', T.includes('12 個月內有效'));
ok('辦法寫出折抵上限', T.includes('30%'));
ok('辦法有草稿提醒', T.includes('草稿'));
ok('辦法不寫保留修改權', !T.includes('保留修改'));
const G = M.termsText(M.newPlan(Object.assign({}, p, {mode:'gift', expiry:0})), r);
ok('贈品模式文字', G.includes('兌換指定贈品') && G.includes('沒有使用期限'));
const A = M.aiPrompt(p, r);
ok('提示詞含規則與不可改數字', A.includes('每滿 NT$100') && A.includes('不要更改任何數字'));

// ---------- 亂數 ----------
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
for(let i = 0; i < 2000; i++){
  const q = M.newPlan({aov:rnd() * 5000, margin:rnd() * 100, tx:rnd() * 5000, memberShare:rnd() * 100, earnSpend:1 + rnd() * 500, earnPts:rnd() * 10, round:rnd() < .5 ? 'floor' : 'exact', ptValue:rnd() * 3, mode:rnd() < .5 ? 'cash' : 'gift', giftCost:rnd() * 100, minRedeem:rnd() * 1000, capPct:rnd() * 100, expiry:Math.floor(rnd() * 37), joinBonus:rnd() * 200, newMembers:rnd() * 300, bdayMult:1 + rnd() * 2, redeemRate:rnd() * 100, lift:rnd() * 30, fixedCost:rnd() * 3000,
    tiers:[{name:'a', mult:1, share:60}, {name:'b', mult:1 + rnd(), share:40}]});
  const x = M.calc(q);
  const fin = ['effRate', 'ptsMonth', 'pointCost', 'gp', 'year1Cost', 'liab12'].every(k => isFinite(x[k]) && x[k] >= 0);
  if(!fin){ ok('亂數 ' + i + ' 數字有限且不為負', false, q); break; }
  const last = x.sim[23];
  if(last.outstanding < -1e-6 || x.sim.some(y => y.redeemed < 0 || y.expired < 0)){ ok('亂數 ' + i + ' 模擬不為負', false, q); break; }
  if(x.pointCost > 0 && q.expiry > 0 && q.expiry < 22 && !near(x.sim[23].cost, x.pointCost, 1e-6)){ ok('亂數 ' + i + ' 穩定後成本＝公式', false, [x.sim[23].cost, x.pointCost]); break; }
  if(x.health.some(h => !h.title || !h.msg)){ ok('亂數 ' + i + ' 健檢有文字', false); break; }
}
ok('2000 組亂數', true);

console.log(bad ? '失敗 ' + bad + '／' + n : '全部通過 ' + n + ' 項');
process.exit(bad ? 1 : 0);
