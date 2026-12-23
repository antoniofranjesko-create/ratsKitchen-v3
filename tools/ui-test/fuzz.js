// Plays the real online page as a human in headless Chrome against a local server.
// Every tap path is followed to its end; a flow the server never acts on is a glitch.
const puppeteer = require('puppeteer-core');
const PORT = process.env.PORT || 3999, GAMES = +(process.env.GAMES || 3), BOTS = +(process.env.BOTS || 3), SEED = process.env.SEED;
const sleep = ms => new Promise(r => setTimeout(r, ms));
let rnd = Math.random;
if (SEED) { let s = +SEED; rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; }
const pick = a => a[Math.floor(rnd() * a.length)];
const EAGER = !!process.env.EAGER;   // tap while the table is still animating, like an impatient person

(async () => {
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--window-size=1280,900'] });
  const page = await browser.newPage();
  const MOBILE = !!process.env.MOBILE;
  await page.setViewport(MOBILE ? { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { width: 1280, height: 900 });
  if (MOBILE) await page.setUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1');
  await page.evaluateOnNewDocument(() => {
    window.__clk = []; window.__em = [];
    const hook = () => { if (typeof socket !== 'undefined' && !socket.__h) { const o = socket.emit.bind(socket); socket.emit = (t, d) => { if (t === 'act') { window.__em.push(d.type + '@' + Math.round(performance.now())); if (window.__em.length > 6) window.__em.shift(); } return o(t, d); }; socket.__h = 1; } };
    setInterval(hook, 200);
    const d = e => { const t = e.target; const c = t.closest && (t.closest('[data-cid],[data-rid],[data-pid],.btn,button') || t); window.__clk.push(e.type + ':' + (c.id || c.dataset && (c.dataset.cid || c.dataset.rid || c.dataset.pid) || c.className || c.tagName) + '@' + Math.round(performance.now())); if (window.__clk.length > 12) window.__clk.shift(); };
    for (const t of ['pointerdown', 'pointerup', 'click']) document.addEventListener(t, d, true);
    const R = () => { if (typeof render === 'function' && !render.__w) { const o = render; window.render = undefined; } };
  });
  const errors = [], glitches = [], ok = {}, seen = {};
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errors.push('console: ' + m.text()); });
  const ev = s => page.evaluate(s);
  // a real mouse tap on the i-th element matching sel (falls back to el.click() if covered)
  const tap = async (sel, i = 0) => {
    const pt = await page.evaluate((sel, i) => {
      const el = document.querySelectorAll(sel)[i]; if (!el) return null;
      const r = el.getBoundingClientRect();
      for (const [fx, fy] of [[0.5, 0.5], [0.15, 0.5], [0.12, 0.3], [0.5, 0.2]]) {
        const x = r.left + r.width * fx, y = r.top + r.height * fy;
        const hit = document.elementFromPoint(x, y);
        if (hit && (hit === el || el.contains(hit))) return { x, y };
      }
      const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { js: true, what: (el.id || el.className || el.tagName) + ' [' + (el.textContent || '').trim().slice(0, 25) + '] covered by ' + (h ? (h.id || h.className || h.tagName) + ' in ' + ((h.closest('[id]') || {}).id || '?') : 'nothing') + ' r=' + [r.left, r.top, r.width, r.height].map(Math.round).join(',') };
    }, sel, i);
    if (!pt) return false;
    if (pt.js) { global.__js = (global.__js || 0) + 1; (global.__jsw = global.__jsw || []).push(pt.what); await page.evaluate((sel, i) => { document.querySelectorAll(sel)[i].click(); document.querySelectorAll('[data-fz]').forEach(e => e.removeAttribute('data-fz')); }, sel, i); return 'js'; }
    global.__lastclk = await page.evaluate((x, y) => { const h = document.elementFromPoint(x, y); return h ? (h.outerHTML || '').slice(0, 200) : null; }, pt.x, pt.y);
    if (process.env.MOBILE) await page.touchscreen.tap(pt.x, pt.y); else await page.mouse.click(pt.x, pt.y, { delay: 40 + Math.floor(rnd() * 80) });
    await page.evaluate(() => document.querySelectorAll('[data-fz]').forEach(e => e.removeAttribute('data-fz'))); return true;
  };
  for (let gi = 0; gi < GAMES; gi++) {
    await page.goto(`http://localhost:${PORT}/`);
    await page.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
    await page.goto(`http://localhost:${PORT}/`);
    await page.type('#name', 'Tester');
    await page.click('#btnCreate');
    await page.waitForSelector('#roomBox:not([hidden])');
    for (let i = 0; i < BOTS; i++) { await page.click('#btnBot'); await sleep(150); }
    if (process.env.TRIAL) { await page.click('#' + process.env.TRIAL); await sleep(200); }   // TRIAL=trPantry or trBelt
    if (process.env.TRIAL_ROWS) { await page.click('#trRows'); await sleep(200); }
    await page.click('#btnStart');
    await page.waitForFunction('typeof S !== "undefined" && S && S.players && !S.over', { timeout: 20000 });
    await ev(`socket.emit('setSpeed', { speed: 2 })`);
    let guard = 0, turns = 0;
    while (guard++ < 4000) {
      const st = await ev(`({ over: !!(NEXT && NEXT.over), mine: !!(NEXT && NEXT.active === YOU), busy, q: QUEUE.length, alive: !!((NEXT.players.find(p=>p.id===YOU)||{}).alive), ov: !document.getElementById('overlay').hidden })`);
      if (st.over || (!st.alive && turns > 0)) break;
      if (!st.mine) { await sleep(120); continue; }
      if (!EAGER && (st.busy || st.q)) { await sleep(120); continue; }
      if (EAGER) await sleep(Math.floor(rnd() * 600));
      if (st.ov) await ev(`closeOverlay()`);
      turns++;
      // one action per loop
      const fp = () => ev(`JSON.stringify([NEXT.turn, NEXT.active, NEXT.evSeq, (NEXT.players.find(p=>p.id===YOU)||{}).hand, (NEXT.players.find(p=>p.id===YOU)||{}).rats, NEXT.youActed, (NEXT.yourActions||[]).length])`);
      const before = await fp();
      const opts = await ev(`(() => { const o = [];
        document.querySelectorAll('#bar .btn').forEach((b, i) => o.push({ kind: 'bar', i, label: b.textContent.trim() }));
        document.querySelectorAll('#hand .card.can').forEach((c, i) => o.push({ kind: 'card', i, label: 'card ' + ((me().hand.find(h => h.id === c.dataset.cid) || {}).card || '?') }));
        return o; })()`);
      if (!opts.length && EAGER && (await ev('busy'))) { await sleep(150); continue; }
      if (!opts.length) { glitches.push({ what: 'my turn but no buttons and no playable cards', acts: await ev(`(S.yourActions||[]).map(a=>a.type)`) }); break; }
      let choice = opts.filter(o => o.label !== 'End turn');
      // spread coverage: prefer options least tried
      choice = choice.length && rnd() < 0.85 ? choice : opts;
      choice.sort((a, b) => (seen[a.label] || 0) - (seen[b.label] || 0));
      const c = rnd() < 0.7 ? choice[0] : pick(choice);
      seen[c.label] = (seen[c.label] || 0) + 1;
      const trail = [c.label]; global.__trail = trail;
      if (c.kind === 'bar') await tap('#bar .btn', c.i);
      else await tap('#hand .card.can', c.i);
      // follow the flow
      let acted = false;
      for (let step = 0; step < (EAGER ? 30 : 12); step++) {
        await sleep(250);
        // let a tap made during animations land before judging (a person taps once, then looks)
        for (let w = 0; w < 40 && (await ev('busy || QUEUE.length > 0 || !!PENDING || !!PENDING_TAP')); w++) await sleep(150);
        if ((await fp()) !== before) { acted = true; break; }
        const s = await ev(`(() => {
          const ov = document.getElementById('overlay');
          if (!ov.hidden) {
            const cands = [...ov.querySelectorAll('.rat.pick, .card.pick, [data-k], [data-c], [data-i], .menu .btn, .btn.primary, .btns .btn')].filter(b => !b.dataset.x && !/cancel|close|back|leave|lobby|again|bot/i.test(b.textContent));
            return { ov: true, n: cands.length, labels: cands.map(b => (b.textContent || b.dataset.rid || '').trim().slice(0, 40)), html: ov.innerText.slice(0, 200) };
          }
          if (MODE) return { mode: MODE.kind, type: MODE.act && MODE.act.type, msg: MODE.msg,
            seats: [...document.querySelectorAll('#seats .seat.target')].length, mineT: document.getElementById('mine').classList.contains('target'),
            myPick: [...document.querySelectorAll('#mine .rat.pick')].length,
            other: [...document.querySelectorAll('#bar .btn')].map(b => b.textContent.trim()) };
          return { idle: true };
        })()`);
        if (s.ov) {
          if (!s.n) { trail.push('sheet with nothing to tap: ' + s.html.replace(/\s+/g, ' ')); break; }
          const k = Math.floor(rnd() * s.n);
          trail.push('sheet→' + s.labels[k]);
          await ev(`(() => { const ov = document.getElementById('overlay'); const cands = [...ov.querySelectorAll('.rat.pick, .card.pick, [data-k], [data-c], [data-i], .menu .btn, .btn.primary, .btns .btn')].filter(b => !b.dataset.x && !/cancel|close|back|leave|lobby|again|bot/i.test(b.textContent)); cands[${k}].setAttribute('data-fz', '1'); })()`); await tap('[data-fz="1"]');
          continue;
        }
        if (s.mode === 'target') {
          const opts2 = []; for (let i = 0; i < s.seats; i++) opts2.push('s' + i); if (s.mineT) opts2.push('me');
          if (!opts2.length) { trail.push(`target mode with nothing lit (${s.type}: ${s.msg})`); break; }
          const t = pick(opts2); trail.push('target ' + t);
          if (t === 'me') { if (!(await tap('#mine .rat'))) await tap('#mine'); }
          else await tap('#seats .seat.target', +t.slice(1));
          continue;
        }
        if (s.mode) {
          if (s.myPick) { trail.push(s.mode + ' pick my rat'); const k = Math.floor(rnd() * s.myPick); await tap('#mine .rat.pick', k); continue; }
          const b = s.other.filter(x => !/cancel|back/i.test(x));
          if (b.length) { trail.push(s.mode + ' bar→' + b[0]); await ev(`[...document.querySelectorAll('#bar .btn')].find(x => x.textContent.trim() === ${JSON.stringify(b[0])}).setAttribute('data-fz','1')`); await tap('[data-fz="1"]'); continue; }
          trail.push(`mode ${s.mode} (${s.type}) with nothing to tap: ${s.msg}`); break;
        }
        if (s.idle && step > 3) { trail.push('nothing happened'); break; }
      }
      if (!acted) {
        await sleep(1500);
        if ((await fp()) !== before) acted = true;
      }
      if (acted) ok[c.label.replace(/^card /, 'card:')] = (ok[c.label] || 0) + 1;
      else {
        glitches.push({ trail, dbg: await ev(`({ busy, q: QUEUE.length, pt: PENDING_TAP, p: !!PENDING, mode: MODE && MODE.kind, ov: !document.getElementById('overlay').hidden, myTurnS: myTurn(), handCan: [...document.querySelectorAll('#hand .card')].map(c => c.dataset.cid + ':' + c.className.replace('card ', '')).join(' '), lastSeq, nseq: NEXT.evSeq, clk: window.__clk.slice(-6), em: window.__em.slice(-3), now: Math.round(performance.now()) })`), acts: await ev(`(S.yourActions||[]).map(a=>a.type+(a.targets?'['+a.targets.length+']':''))`) });
        // reset: close any sheet / mode, end the turn if possible
        await ev(`(() => { try { closeOverlay(); } catch (e) {} MODE = null; render(); })()`);
        if (glitches.length > 60) break;
      }
    }
    console.error(`game ${gi + 1} done after ${turns} human actions`);
  }
  console.log(JSON.stringify({ jsTaps: global.__js || 0, jsWhat: global.__jsw || [], ok, errors: [...new Set(errors)].slice(0, 30), glitches }, null, 1));
  await browser.close();
  process.exit(0);
})().catch(e => { console.error('LAST TRAIL', JSON.stringify(global.__trail), 'LAST CLK', JSON.stringify(global.__lastclk)); console.error(e); process.exit(1); });
