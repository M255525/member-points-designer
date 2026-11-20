# 端對端測試：python tools/e2e_mpd.py [截圖資料夾]
# 自己在 port 8914 起靜態伺服器（不佔用正式預覽的 8904）
import sys, io, os, json, subprocess, time, urllib.request
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', line_buffering=True)
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
SHOTS = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'tools', '_shots')
os.makedirs(SHOTS, exist_ok=True)
PORT = 8914
BASE = 'http://127.0.0.1:%d/' % PORT
fails = []
def ok(name, cond, extra=''):
    print(('✓ ' if cond else '✗ ') + name + (('  ' + str(extra)) if extra and not cond else ''))
    if not cond: fails.append(name)

srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--bind', '127.0.0.1', '--directory', ROOT], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
for _ in range(40):
    try: urllib.request.urlopen(BASE, timeout=1); break
    except Exception: time.sleep(.25)
try:
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport={'width': 1280, 'height': 900})
        ctx.grant_permissions(['clipboard-read', 'clipboard-write'], origin=BASE.rstrip('/'))
        pg = ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(BASE); pg.wait_for_timeout(700)
        ok('首次造訪跳出警語', pg.locator('#modal.show').count() == 1 and '使用警語' in pg.inner_text('#modalBox'))
        pg.click('#modalBox [data-act=close]')
        ok('重新整理不再跳警語', (pg.reload(), pg.wait_for_timeout(500), pg.locator('#modal.show').count() == 0)[2])
        ok('沒有 JS 錯誤', not errs, errs)
        ok('集點卡 SVG', pg.locator('#card svg').count() == 1)
        ok('重點四格', pg.locator('#sum .kpi > div').count() == 4)
        ok('五個分頁', pg.locator('.tabs button').count() == 5)
        ok('頁尾有計數器與創作者', pg.locator('.foot img[src*="memberpointsdesigner"]').count() == 1 and '創作者' in pg.inner_text('.foot'))

        # 輸入不重繪表單、保留焦點，重點即時更新
        k0 = pg.inner_text('#sum .kpi > div:nth-child(1) b')
        aov = pg.locator('[data-f=aov]'); aov.fill(''); aov.type('180')
        ok('改客單價後焦點還在', pg.evaluate("document.activeElement.dataset.f") == 'aov')
        ok('回饋率即時更新', pg.inner_text('#sum .kpi > div:nth-child(1) b') == '0.56%', pg.inner_text('#sum .kpi > div:nth-child(1) b'))
        ok('即時說明提到零頭', '零頭不計' in pg.inner_text('#liveEarn'))
        pg.click('[data-set=round][data-val=exact]')
        ok('改按比例給點', pg.inner_text('#sum .kpi > div:nth-child(1) b') == '1.00%')
        pg.click('[data-set=round][data-val=floor]')
        # 用途切換
        pg.click('[data-set=mode][data-val=gift]')
        ok('兌換贈品出現贈品成本欄', pg.locator('[data-f=giftCost]').count() == 1 and pg.locator('[data-f=capPct]').count() == 0)
        pg.click('[data-set=mode][data-val=cash]')
        ok('切回折抵', pg.locator('[data-f=capPct]').count() == 1)
        # 空白欄位離開時整理回合法值
        m = pg.locator('[data-f=margin]'); m.fill(''); m.press('Tab')
        ok('空白毛利離開後變 0', pg.input_value('[data-f=margin]') == '0')
        m.fill('60'); m.press('Tab')
        # 等級
        pg.click('[data-act=addTier]')
        ok('加等級', pg.locator('.tiers tbody tr').count() == 2)
        ok('新等級自動分 20%、合計仍 100', pg.input_value('[data-tier="0"][data-tf=share]') == '80' and pg.input_value('[data-tier="1"][data-tf=share]') == '20' and '要調成 100%' not in pg.inner_text('#liveTier'))
        pg.locator('[data-tier="1"][data-tf=share]').fill('50')
        ok('占比不是 100 提醒', '要調成 100%' in pg.inner_text('#liveTier'))
        pg.locator('[data-tier="0"][data-tf=share]').fill('70'); pg.locator('[data-tier="1"][data-tf=share]').fill('30')
        ok('占比修好後不提醒', '要調成 100%' not in pg.inner_text('#liveTier'))
        pg.click('[data-deltier="1"]')
        ok('刪等級', pg.locator('.tiers tbody tr').count() == 1)

        # 套用範本
        pg.click('[data-act=applyTpl]'); pg.click('[data-tpl=retail][data-mode=apply]')
        ok('套用零售範本', '巷口選物店' in pg.inner_text('#card') and pg.input_value('[data-f=aov]') == '650')
        st = pg.evaluate('window._mpd.S')
        r = pg.evaluate('(() => { const c = window._mpd.calc(); return {lights:c.lights, eff:c.effRate}; })()')
        ok('方案標籤沒有紅燈點', pg.locator('.ptab[aria-pressed=true] .lt i').count() == r['lights']['red'] + r['lights']['yellow'])
        pg.screenshot(path=os.path.join(SHOTS, '01_rules.png'), full_page=True)

        # 新方案、複製、比較
        pg.click('[data-act=newPlan]'); pg.click('[data-tpl=cafe][data-mode=new]')
        ok('新增方案 B', pg.locator('.ptab').count() == 2 and pg.inner_text('.ptab[aria-pressed=true]').startswith('方案 B'))
        pg.click('[data-act=dupPlan]')
        ok('複製成方案 C', pg.locator('.ptab').count() == 3)
        ok('3 個方案後不能再加', pg.locator('[data-act=newPlan]').count() == 0)
        pg.click('.tabs [data-tab=compare]')
        ok('比較表 3 欄', pg.locator('#panel-compare thead th').count() == 4)
        ok('比較表有最佳標記', '★' in pg.inner_text('#panel-compare'))
        pg.screenshot(path=os.path.join(SHOTS, '02_compare.png'), full_page=True)
        pg.click('[data-act=delPlan]'); pg.click('[data-act=delYes]')
        ok('刪除方案', pg.locator('.ptab').count() == 2)

        # 成本
        pg.click('.ptab[data-plan="0"]'); pg.click('.tabs [data-tab=cost]')
        ok('成本表 12 列', pg.locator('#panel-cost tbody tr').count() == 12)
        pg.click('[data-act=toggleAll]')
        ok('展開 24 列', pg.locator('#panel-cost tbody tr').count() == 24)
        ok('走勢圖', pg.locator('#panel-cost .chart svg rect').count() == 24)
        csv = pg.evaluate('window._mpd.csvText()')
        ok('CSV 有 BOM 與 24 個月', csv.startswith('﻿') and csv.count('\r\n') >= 32)
        pg.screenshot(path=os.path.join(SHOTS, '03_cost.png'), full_page=True)

        # 健檢
        pg.click('.tabs [data-tab=health]')
        n = pg.evaluate('window._mpd.calc().health.length')
        ok('健檢項目數一致', pg.locator('#panel-health .hi').count() == n)
        order = pg.eval_on_selector_all('#panel-health .hi', 'e => e.map(x => x.className.split(" ")[1])')
        rank = {'red': 0, 'yellow': 1, 'green': 2}
        ok('紅燈排前面', [rank[x] for x in order] == sorted(rank[x] for x in order))
        # 故意做壞
        pg.click('.tabs [data-tab=rules]')
        pg.locator('[data-f=earnPts]').fill('30')
        pg.click('#sum .lightsum button')
        ok('重點區燈號按鈕跳到健檢', pg.is_visible('#panel-health'))
        ok('回饋太高出現紅燈', pg.locator('#panel-health .hi.red').count() >= 1)
        pg.screenshot(path=os.path.join(SHOTS, '04_health.png'), full_page=True)
        pg.click('.tabs [data-tab=rules]'); pg.locator('[data-f=earnPts]').fill('1')

        # 權益說明
        pg.click('.tabs [data-tab=terms]')
        ok('草稿有店名', '巷口選物店' in pg.inner_text('#termsText'))
        pg.click('[data-act=copyTerms]'); pg.wait_for_timeout(200)
        ok('複製草稿', '會員點數辦法' in pg.evaluate('navigator.clipboard.readText()'))
        pg.click('[data-act=copyPrompt]'); pg.wait_for_timeout(200)
        ok('複製 AI 提示詞', '不要更改任何數字' in pg.evaluate('navigator.clipboard.readText()'))
        pg.screenshot(path=os.path.join(SHOTS, '05_terms.png'), full_page=True)

        # 存檔
        pg.reload(); pg.wait_for_timeout(500)
        ok('重新整理後方案還在', pg.locator('.ptab').count() == 2 and pg.input_value('[data-f=aov]') if pg.is_visible('[data-f=aov]') else pg.locator('.ptab').count() == 2)
        ok('記住分頁', pg.get_attribute('.tabs [aria-selected=true]', 'data-tab') == 'terms')

        # 分享
        url = pg.evaluate('window._mpd.shareURL()')
        sh = ctx.new_page(); sh.goto(BASE + 'index.html?x=1#' + url.split('#')[1]); sh.wait_for_timeout(600)
        ok('分享連結進入只看模式', sh.is_visible('.viewbar') and sh.evaluate('window._mpd.viewOnly'))
        ok('分享的方案數', sh.locator('.ptab').count() == 2)
        sh.click('.tabs [data-tab=rules]'); sh.locator('[data-f=aov]').fill('999')
        own = json.loads(sh.evaluate("localStorage.getItem('mpd.state')"))
        ok('只看模式不存檔', own['plans'][0]['aov'] != 999)
        sh.click('[data-act=leaveShared]')
        ok('離開分享回到自己的方案', not sh.is_visible('.viewbar') and '#s=' not in sh.url)
        bad = ctx.new_page(); bad.goto(BASE + '#s=壞掉'); bad.wait_for_timeout(400)
        ok('壞掉的分享連結不會出錯', not bad.is_visible('.viewbar'))

        # 設定
        pg.click('[data-act=settings]')
        ok('設定有三區', pg.locator('.set-sec').count() == 3)
        pg.click('.set-sec[data-sec=about] summary')
        ok('關於本工具有計數器與手冊', pg.locator('.set-sec[data-sec=about] img[src*="memberpointsdesigner"]').count() == 1 and pg.locator('.set-sec[data-sec=about] a[href="manual.html"]').count() == 1)
        pg.click('.set-sec[data-sec=view] summary'); pg.click('[data-fontsize=xl]')
        ok('大字', pg.evaluate("document.documentElement.dataset.fsize") == 'xl')
        pg.click('[data-fontsize=m]'); pg.click('#modalBox [data-act=close]')
        pg.reload(); pg.click('[data-act=settings]')
        ok('記住展開的設定區', pg.locator('.set-sec[open]').count() == 2)
        pg.keyboard.press('Escape')
        ok('Esc 關閉', pg.locator('#modal.show').count() == 0)

        # PWA
        sw = pg.evaluate("navigator.serviceWorker.getRegistration().then(r => !!r)")
        ok('Service worker 已註冊', sw)
        ok('manifest 可讀', json.loads(urllib.request.urlopen(BASE + 'manifest.json').read())['short_name'] == '點數設計')

        # 列印
        pg.emulate_media(media='print')
        ok('列印時顯示成本與健檢', pg.is_visible('#panel-cost') and pg.is_visible('#panel-health') and not pg.is_visible('#panel-rules'))
        ok('列印有浮水印', pg.locator('#pdfWatermark img').count() == 1)
        pg.pdf(path=os.path.join(SHOTS, '06_print.pdf'))
        pg.emulate_media(media='screen')

        # 手冊
        mp = ctx.new_page(); mp.goto(BASE + 'manual.html')
        ok('手冊有完整創作者', mp.locator('#creator tbody tr').count() == 7)
        ok('手冊計數器', mp.locator('img[src*="memberpointsdesigner.manual"]').count() == 1)

        # 手機
        m = b.new_context(viewport={'width': 390, 'height': 820}).new_page()
        m.goto(BASE); m.wait_for_timeout(500)
        if m.locator('#modal.show').count(): m.click('#modalBox [data-act=close]')
        for t in ['rules', 'cost', 'health', 'compare', 'terms']:
            m.click('.tabs [data-tab=%s]' % t)
            w = m.evaluate('document.documentElement.scrollWidth')
            ok('手機 %s 不橫向捲動' % t, w <= 390, w)
        m.click('.tabs [data-tab=rules]')
        m.screenshot(path=os.path.join(SHOTS, '07_mobile.png'), full_page=False)
        ok('全程沒有 JS 錯誤', not errs, errs)
        b.close()
finally:
    srv.terminate()
print('\n' + ('全部通過' if not fails else '失敗 %d 項：%s' % (len(fails), '、'.join(fails))))
sys.exit(1 if fails else 0)
