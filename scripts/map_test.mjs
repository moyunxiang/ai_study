#!/usr/bin/env node
/* 领域地图的手势回归：默认按原始大小画并且可以左右滚、鼠标拖动平移、“适应”、Ctrl+滚轮、展开画面外的分支，
   以及手机上的单指滑动、双指捏合（用 Chrome 的调试协议发真实的触摸事件）、分支页里的树。

   先构建，再起一个本地服务：python3 -m http.server 8791 --bind 127.0.0.1 -d docs
   PW_DIR=<装了playwright的目录> node scripts/map_test.mjs            （BASE=... 可以换地址）
   只用本机的 Chrome。统计脚本的请求一律拦掉，不会被计入访问数据。 */
import {createRequire} from 'node:module';
const require = createRequire(process.env.PW_DIR + '/');
const {chromium} = require('playwright');
const B = process.env.BASE || 'http://127.0.0.1:8791/', b = await chromium.launch({channel: 'chrome'});
let bad = 0; const ck = (name, ok, extra = '') => { console.log(ok ? '  ✓' : '  ✗', name, extra); if (!ok) bad++; };
const st = pg => pg.evaluate(() => { const sc = document.querySelector('#scroller'), z = document.querySelector('.zp'); return {l: sc.scrollLeft, t: sc.scrollTop, cw: sc.clientWidth, ch: sc.clientHeight, sw: sc.scrollWidth, sh: sc.scrollHeight, pct: z && z.textContent, fit: document.querySelector('button[data-zoom="0"]').classList.contains('on'), panel: !document.querySelector('#panel').hidden, tf: document.querySelector('.tz').style.transform}; });
{ // 桌面
  const ctx = await b.newContext({viewport: {width: 1280, height: 800}}); await ctx.route(/umami/, r => r.abort());
  const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  await pg.addInitScript(() => { try { localStorage.setItem('aimap.mapHint', '1'); } catch {} });
  await pg.goto(B + '#/map', {waitUntil: 'load'}); await pg.waitForSelector('.nd'); await pg.waitForTimeout(600);
  let s = await st(pg); console.log('桌面 1280×800', JSON.stringify(s));
  ck('默认100%、不是适应', s.pct === '100%' && !s.fit);
  ck('默认可以左右滚（时间轴没被压进一屏）', s.sw > s.cw * 1.5, `${s.sw} vs ${s.cw}`);
  const box = await pg.locator('#scroller').boundingBox();
  // 拖动空白处平移
  await pg.mouse.move(box.x + 700, box.y + 330); await pg.mouse.down(); await pg.mouse.move(box.x + 400, box.y + 300, {steps: 6}); await pg.mouse.up(); await pg.waitForTimeout(100);
  s = await st(pg); ck('按住空白处向左拖300px，图向右滚300px', Math.abs(s.l - 300) <= 2, `scrollLeft=${s.l}`); ck('拖完不弹面板', !s.panel);
  // 在节点上起拖：平移，不选中
  const nd = pg.locator('.nd').filter({hasText: '感知机'}).first(); const nb = await nd.boundingBox();
  await pg.mouse.move(nb.x + 20, nb.y + 10); await pg.mouse.down(); await pg.mouse.move(nb.x + 120, nb.y + 10, {steps: 5}); await pg.mouse.up(); await pg.waitForTimeout(100);
  s = await st(pg); ck('在节点上起拖也是平移，不选中节点', Math.abs(s.l - 200) <= 2 && !s.panel && /#\/map/.test(pg.url()), `scrollLeft=${s.l} panel=${s.panel}`);
  await nd.click(); await pg.waitForTimeout(200); s = await st(pg); ck('不拖、直接点节点：选中并出面板', s.panel);
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(100);
  // 适应
  await pg.locator('button[data-zoom="0"]').click(); await pg.waitForTimeout(900); s = await st(pg);
  ck('“适应”把整张图缩进一屏', s.fit && s.sw <= s.cw + 1 && s.sh <= s.ch + 1, JSON.stringify(s));
  await pg.locator('.zp').click(); await pg.waitForTimeout(900); s = await st(pg); ck('点百分比回到100%', s.pct === '100%' && !s.fit);
  // Ctrl+滚轮
  await pg.mouse.move(box.x + 600, box.y + 300); await pg.keyboard.down('Control'); await pg.mouse.wheel(0, -100); await pg.keyboard.up('Control'); await pg.waitForTimeout(900);
  s = await st(pg); ck('Ctrl+滚轮放大', parseInt(s.pct) > 100, s.pct);
  await pg.locator('.zp').click(); await pg.waitForTimeout(900);
  // 展开整段在画面外的分支
  await pg.evaluate(() => document.querySelector('#scroller').scrollTo(0, 0)); await pg.locator('button[data-open="llm"]').click(); await pg.waitForTimeout(1200);
  s = await st(pg); ck('停在1943年处展开LLM（2017年才开始，在画面外）：滚到它开始的年份', s.l > 300, `scrollLeft=${s.l}`);
  await pg.locator('button[data-open="llm"]').click(); await pg.waitForTimeout(300);
  await pg.reload({waitUntil: 'load'}); await pg.waitForSelector('.nd'); await pg.waitForTimeout(500); s = await st(pg); ck('刷新后仍是100%', s.pct === '100%');
  // 旧版本存的 zoom:0 不会把人带回“适应”
  await pg.evaluate(() => localStorage.setItem('aimap.tree', JSON.stringify({tier: 2, dir: '', zoom: 0, open: [], joins: true}))); await pg.reload({waitUntil: 'load'}); await pg.waitForSelector('.nd'); await pg.waitForTimeout(500);
  s = await st(pg); ck('老访客（存着旧的 zoom:0）打开也是100%', s.pct === '100%' && !s.fit);
  ck('没有脚本报错', !errs.length, errs.join(' | '));
  await ctx.close();
}
{ // 手机
  const ctx = await b.newContext({viewport: {width: 390, height: 844}, deviceScaleFactor: 2, hasTouch: true, isMobile: true}); await ctx.route(/umami/, r => r.abort());
  const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(String(e)));
  await pg.goto(B + '#/map', {waitUntil: 'load'}); await pg.waitForSelector('.nd'); await pg.waitForTimeout(600);
  let s = await st(pg); console.log('手机 390×844', JSON.stringify(s));
  ck('手机上打开领域地图就是树', true); ck('100%，可以左右滑', s.pct === '100%' && s.sw > s.cw * 3, `${s.sw} vs ${s.cw}`);
  ck('第一次的提示只有一句', await pg.locator('#thint.brief p').count() === 1 && await pg.evaluate(() => document.querySelector('#thint').offsetHeight < 110));
  ck('整页没有横向溢出', await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const cdp = await ctx.newCDPSession(pg), box = await pg.locator('#scroller').boundingBox(), cx = box.x + 240, cy = box.y + 300;
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', {type, touchPoints: pts.map(([x, y], id) => ({x, y, id}))});
  // 单指左滑
  await touch('touchStart', [[cx + 100, cy]]); for (let i = 1; i <= 8; i++) await touch('touchMove', [[cx + 100 - i * 25, cy]]); await touch('touchEnd', []); await pg.waitForTimeout(500);
  s = await st(pg); ck('单指左滑：图向右滚', s.l > 100, `scrollLeft=${s.l}`);
  // 双指捏合缩小
  await touch('touchStart', [[cx - 100, cy], [cx + 100, cy]]); for (let i = 1; i <= 10; i++) await touch('touchMove', [[cx - 100 + i * 6, cy], [cx + 100 - i * 6, cy]]); await touch('touchEnd', []); await pg.waitForTimeout(900);
  s = await st(pg); ck('双指捏合：缩小', parseInt(s.pct) < 80, s.pct + ' ' + s.tf); ck('捏合没有缩放整个网页', await pg.evaluate(() => Math.abs(visualViewport.scale - 1) < .01));
  await touch('touchStart', [[cx - 40, cy], [cx + 40, cy]]); for (let i = 1; i <= 10; i++) await touch('touchMove', [[cx - 40 - i * 8, cy], [cx + 40 + i * 8, cy]]); await touch('touchEnd', []); await pg.waitForTimeout(900);
  s = await st(pg); ck('双指张开：放大', parseInt(s.pct) > 100, s.pct);
  // 点一个在屏幕下半部的节点：底部面板升起后，节点应该露在面板上方
  const low = await pg.evaluate(() => { const sc = document.querySelector('#scroller').getBoundingClientRect(); for (const el of document.querySelectorAll('.nd')) { const r = el.getBoundingClientRect(); if (r.top > sc.top + sc.height * .7 && r.bottom < sc.bottom - 4 && r.left > sc.left + 110 && r.right < sc.right - 10) return {id: el.dataset.id, x: r.left + 14, y: r.top + r.height / 2}; } return null; });
  if (low) { await pg.touchscreen.tap(low.x, low.y); await pg.waitForTimeout(1200);
    const v = await pg.evaluate(id => { const a = document.querySelector(`.nd[data-id="${CSS.escape(id)}"]`).getBoundingClientRect(), p = document.querySelector('#panel'); return {open: !p.hidden, above: a.bottom <= p.getBoundingClientRect().top}; }, low.id);
    ck('点屏幕下半部的节点：面板升起后节点没有被盖住', v.open && v.above, JSON.stringify(v)); await pg.locator('#panel .x').click();
  } else ck('点屏幕下半部的节点（这次画面下半部没有节点，跳过）', true);
  // 缩到最小时，左边的行名互不重叠
  await pg.evaluate(() => document.querySelector('.mapbar').scrollTo(9999, 0)); await pg.locator('button[data-zoom="0"]').click(); await pg.waitForTimeout(1000);
  const lap = await pg.evaluate(() => { const rs = [...document.querySelectorAll('.tbs .tlw:not([hidden])')].map(e => e.firstElementChild.getBoundingClientRect()).filter(r => r.height).sort((a, b) => a.top - b.top); let n = 0; for (let i = 1; i < rs.length; i++) if (rs[i].top < rs[i - 1].bottom - 3) n++; return [n, rs.length]; });
  ck('“适应”（缩到最小）时左边的行名不互相压住', lap[0] === 0 && lap[1] >= 6, `重叠${lap[0]}处 / 共${lap[1]}个`);
  await pg.goto(B + '#/track/llm', {waitUntil: 'load'}); await pg.waitForSelector('#ttree .nd'); 
  const t = await pg.evaluate(() => { const b = document.querySelector('#ttree'); return {btn: !!document.querySelector('#tshow'), sw: b.scrollWidth, cw: b.clientWidth, doc: document.documentElement.scrollWidth <= innerWidth}; });
  ck('分支页：树直接画出来，框内可左右滑，整页不溢出', !t.btn && t.sw > t.cw * 2 && t.doc, JSON.stringify(t));
  await pg.goto(B + '#/map?view=list', {waitUntil: 'load'}); await pg.waitForSelector('.trk'); ck('列表版仍可打开', await pg.locator('.trk').count() === 16);
  ck('没有脚本报错', !errs.length, errs.join(' | '));
  await ctx.close();
}
await b.close(); console.log(bad ? `\n${bad} 项不通过` : '\n全部通过'); process.exit(bad ? 1 : 0);
